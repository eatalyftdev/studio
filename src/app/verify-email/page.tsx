
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { sendEmailVerification, reload } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { MailCheck, Car } from 'lucide-react';
import Link from 'next/link';

export default function VerifyEmailPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [resendLoading, setResendLoading] = useState(false);
  const [continueLoading, setContinueLoading] = useState(false);

  // Effect to periodically check verification status
  useEffect(() => {
    if (user && !user.emailVerified) {
      const interval = setInterval(async () => {
        await reload(user);
        if (user.emailVerified) {
          router.push('/dashboard');
        }
      }, 5000); // Check every 5 seconds
      return () => clearInterval(interval);
    }
  }, [user, router]);

  // If the user is somehow verified while on this page, send them to the dashboard.
  useEffect(() => {
    if (user?.emailVerified) {
      router.push('/dashboard');
    }
  }, [user, router]);


  const handleContinue = async () => {
    if (!user) return;
    setContinueLoading(true);
    try {
        await reload(user);
        if (user.emailVerified) {
            toast({
                title: 'Verification Successful!',
                description: 'Redirecting you to the dashboard.',
            });
            router.push('/dashboard');
        } else {
            toast({
                variant: 'destructive',
                title: 'Email Not Verified Yet',
                description: 'Please check your inbox for the verification link and try again.',
            });
        }
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: error.message || 'Could not check verification status.',
        });
    } finally {
        setContinueLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Not Logged In',
        description: 'You need to be logged in to resend a verification email.',
      });
      return;
    }
    setResendLoading(true);
    try {
      await sendEmailVerification(user);
      toast({
        title: 'Email Sent!',
        description: 'A new verification email has been sent to your address.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error Sending Email',
        description: error.message || 'Could not resend verification email.',
      });
    } finally {
      setResendLoading(false);
    }
  };

  // If user is already verified, the useEffect hook will redirect.
  // We can return null or a loading indicator to prevent rendering the rest of the page.
  if (user?.emailVerified) {
    return null;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary p-4">
      <Link href="/" className="absolute top-4 left-4 flex items-center gap-2 text-foreground">
        <Car className="h-6 w-6" />
        <span className="font-semibold">Eatalyft Horizon</span>
      </Link>
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
            <MailCheck className="h-10 w-10 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold">Verify Your Email</CardTitle>
          <CardDescription>
            A verification link has been sent to{' '}
            <span className="font-semibold text-foreground">
              {isUserLoading ? 'your email' : user?.email}
            </span>.
            Click the link in the email, then click "Continue" below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            onClick={handleContinue}
            disabled={continueLoading || isUserLoading}
            className="w-full"
          >
            {continueLoading ? 'Checking...' : 'Continue'}
          </Button>
          <Button
            onClick={handleResendVerification}
            disabled={resendLoading || isUserLoading}
            variant="secondary"
            className="w-full"
          >
            {resendLoading ? 'Sending...' : 'Resend Verification Email'}
          </Button>
          <Button variant="outline" className="w-full" asChild>
            <Link href="/login">Back to Login</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
