'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { updateProfile, updateEmail, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

const profileFormSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email address'),
});

const passwordFormSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string()
}).refine(data => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
});


type ProfileFormValue = z.infer<typeof profileFormSchema>;
type PasswordFormValue = z.infer<typeof passwordFormSchema>;


export default function AdminProfilePage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const userRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);
  
  const { data: userProfile, isLoading: isProfileLoading } = useDoc(userRef);

  const profileForm = useForm<ProfileFormValue>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
    },
  });

  const passwordForm = useForm<PasswordFormValue>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    },
  });

  useEffect(() => {
    if (userProfile) {
        profileForm.reset({
            firstName: userProfile.firstName,
            lastName: userProfile.lastName,
            email: user.email || '',
        });
    } else if (user) {
        profileForm.reset({
            firstName: user.displayName?.split(' ')[0] || '',
            lastName: user.displayName?.split(' ').slice(1).join(' ') || '',
            email: user.email || '',
        });
    }
  }, [user, userProfile, profileForm]);


  if (isUserLoading || isProfileLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    return <p>You must be logged in to view this page.</p>;
  }

  const onProfileSubmit = async (data: ProfileFormValue) => {
    setProfileLoading(true);
    try {
        // Update Firebase Auth display name
        const newDisplayName = `${data.firstName} ${data.lastName}`;
        if (user.displayName !== newDisplayName) {
            await updateProfile(user, { displayName: newDisplayName });
        }
        
        // Update Firebase Auth email if changed (requires re-authentication)
        if (user.email !== data.email) {
            // This is a sensitive operation and Firebase requires recent sign-in.
            // In a real app, you would prompt for the password here.
            // For simplicity, we'll assume the user has recently signed in.
            // A more robust solution would involve a modal to capture the password.
             toast({
                title: "Email Change requires Re-authentication",
                description: "For security, changing your email requires you to re-enter your password. This feature is not yet fully implemented.",
                variant: "destructive"
            });
            // await updateEmail(user, data.email);
        }

        const adminDocRef = doc(firestore, 'admins', user.uid);
        const adminDataToUpdate = {
            displayName: newDisplayName,
            email: data.email, // Keep email in sync
        };

        setDocumentNonBlocking(adminDocRef, adminDataToUpdate, { merge: true });

        toast({
            title: 'Profile Updated',
            description: 'Your profile information has been saved.',
        });
    } catch (error: any) {
        console.error('Error updating profile:', error);
        toast({
            variant: 'destructive',
            title: 'Update Failed',
            description: error.message || 'Could not update your profile.',
        });
    } finally {
        setProfileLoading(false);
    }
  };
  
  const onPasswordSubmit = async (data: PasswordFormValue) => {
    setPasswordLoading(true);
    if(!user || !user.email) {
        toast({ variant: 'destructive', title: 'Error', description: 'No user is logged in.'});
        setPasswordLoading(false);
        return;
    }

    try {
        const credential = EmailAuthProvider.credential(user.email, data.currentPassword);
        // Re-authenticate user before changing password
        await reauthenticateWithCredential(user, credential);

        // Now update the password
        await updatePassword(user, data.newPassword);

        toast({
            title: "Password Updated",
            description: "Your password has been changed successfully.",
        });
        passwordForm.reset();

    } catch (error: any) {
         console.error('Error updating password:', error);
         toast({
            variant: 'destructive',
            title: 'Password Change Failed',
            description: error.code === 'auth/wrong-password' ? 'The current password you entered is incorrect.' : error.message || 'Could not update your password.',
        });
    } finally {
        setPasswordLoading(false);
    }
  }

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">Account Settings</h2>
      <Card>
        <CardHeader>
          <CardTitle>Profile Information</CardTitle>
          <CardDescription>Manage your personal details.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...profileForm}>
            <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-6 max-w-lg">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <FormField
                    control={profileForm.control}
                    name="firstName"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>First Name</FormLabel>
                        <FormControl>
                        <Input {...field} disabled={profileLoading} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                 <FormField
                    control={profileForm.control}
                    name="lastName"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Last Name</FormLabel>
                        <FormControl>
                        <Input {...field} disabled={profileLoading} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
              </div>
              <FormField
                control={profileForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email Address</FormLabel>
                    <FormControl>
                      <Input {...field} disabled />
                    </FormControl>
                     <FormDescription>Changing your email is not fully supported yet.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={profileLoading}>
                {profileLoading ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
      
      <Separator />

      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
          <CardDescription>Update your login password for security.</CardDescription>
        </CardHeader>
        <CardContent>
            <Form {...passwordForm}>
                <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-6 max-w-lg">
                    <FormField
                        control={passwordForm.control}
                        name="currentPassword"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Current Password</FormLabel>
                            <FormControl>
                            <Input type="password" {...field} disabled={passwordLoading} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={passwordForm.control}
                        name="newPassword"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>New Password</FormLabel>
                            <FormControl>
                            <Input type="password" {...field} disabled={passwordLoading} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={passwordForm.control}
                        name="confirmPassword"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Confirm New Password</FormLabel>
                            <FormControl>
                            <Input type="password" {...field} disabled={passwordLoading} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <Button type="submit" disabled={passwordLoading}>
                        {passwordLoading ? 'Updating...' : 'Update Password'}
                    </Button>
                </form>
            </Form>
        </CardContent>
      </Card>
    </div>
  );
}
