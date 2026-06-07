
'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Camera, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Label } from '@/components/ui/label';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';

const formSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email(),
});

type ProfileFormValue = z.infer<typeof formSchema>;

export default function EditProfilePage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const { uploadFile, isUploading } = useS3Upload();
  
  const userRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc(userRef);

  const form = useForm<ProfileFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
        firstName: '',
        lastName: '',
        email: '',
    },
  });

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if(userProfile) {
        form.reset({
            firstName: userProfile.firstName,
            lastName: userProfile.lastName,
            email: user?.email || '',
        });
    } else if (user) {
        form.reset({
            firstName: user.displayName?.split(' ')[0] || '',
            lastName: user.displayName?.split(' ').slice(1).join(' ') || '',
            email: user.email || '',
        });
    }
  }, [user, userProfile, form]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !user || !userRef) return;

      const result = await uploadFile(file, 'users');
      if (result) {
          await (supabase as any).from('profiles').update({ photo_url: result.publicUrl }).eq('id', user.uid);
          await updateDoc(userRef, { 
              photoURL: result.publicUrl,
              updatedAt: serverTimestamp() 
          });
          toast({ title: "Identity Updated", description: "Profile portrait successfully synchronized." });
      }
  };

  if (isUserLoading || isProfileLoading || !user) {
    return <LoadingSpinner />;
  }

  const onSubmit = async (data: ProfileFormValue) => {
    setLoading(true);
    try {
      if (user.displayName !== `${data.firstName} ${data.lastName}`) {
        await (supabase as any).from('profiles').update({ display_name: `${data.firstName} ${data.lastName}` }).eq('id', user.uid);
        await supabase.auth.updateUser({ data: { display_name: `${data.firstName} ${data.lastName}` } });
      }

      if (!userRef) return;

      const userDataToUpdate = {
        firstName: data.firstName,
        lastName: data.lastName,
      };

      setDocumentNonBlocking(userRef, userDataToUpdate, { merge: true });

      toast({
        title: 'Profile Updated',
        description: 'Your profile has been successfully updated.',
      });
      router.push('/profile');
    } catch (error) {
      console.error('Error updating profile:', error);
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: (error as Error).message || 'Could not update your profile.',
      });
    } finally {
      setLoading(false);
    }
  };

  const initials = `${userProfile?.firstName?.[0] || user?.displayName?.[0] || ''}${userProfile?.lastName?.[0] || ''}`.toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-background font-display">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/50 px-6 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <h1 className="text-xl font-black uppercase tracking-tighter text-foreground">Edit Identity</h1>
            </div>
            <Button variant="link" onClick={form.handleSubmit(onSubmit)} className="text-primary font-black uppercase text-xs" disabled={loading}>
                {loading ? 'Syncing...' : 'Save'}
            </Button>
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="max-w-2xl mx-auto space-y-12">
          
          <div className="flex flex-col items-center gap-6 py-10 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner">
              <div className="relative group">
                  <div className="size-32 rounded-full border-4 border-background shadow-2xl relative z-10 overflow-hidden bg-secondary">
                      {user.photoURL ? (
                          <Image 
                            src={user.photoURL} 
                            alt="Profile" 
                            fill 
                            className="object-cover" 
                            sizes="128px"
                          />
                      ) : (
                          <Avatar className="size-full">
                              <AvatarFallback className="text-3xl font-black">{initials}</AvatarFallback>
                          </Avatar>
                      )}
                  </div>
                  <input type="file" id="avatar-input" className="sr-only" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                  <Label htmlFor="avatar-input" className="absolute bottom-1 right-1 size-10 rounded-xl bg-primary text-white shadow-xl border-4 border-background flex items-center justify-center z-20 cursor-pointer hover:scale-110 transition-transform">
                      {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                  </Label>
              </div>
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60 text-center">Sync Identity Media</p>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 bg-card p-8 rounded-[2.5rem] border border-border/50 shadow-sm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal First Name</FormLabel>
                        <FormControl>
                        <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base px-6 shadow-inner text-foreground" {...field} disabled={loading} />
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
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal Last Name</FormLabel>
                        <FormControl>
                        <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base px-6 shadow-inner text-foreground" {...field} disabled={loading} />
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Communication Proxy</FormLabel>
                    <FormControl>
                      <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base px-6 shadow-inner opacity-60 text-foreground" {...field} disabled />
                    </FormControl>
                     <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]" disabled={loading}>
                <Save className="size-5 mr-2" />
                {loading ? 'SYNCHRONIZING CORE...' : 'COMMIT INTELLIGENCE'}
              </Button>
            </form>
          </Form>
        </div>
      </main>
    </div>
  );
}
