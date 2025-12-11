'use client';

import Link from 'next/link';
import { UseFormReturn } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { GoogleLogo, AppleLogo, FacebookLogo } from '@/components/icons';
import { Button } from './ui/button';
import { Rocket } from 'lucide-react';
import { Separator } from './ui/separator';

interface AuthFormProps {
  form: UseFormReturn<any>;
  activeTab: 'login' | 'signup';
  formFields: React.ReactNode;
  loading: boolean;
  googleLoading: boolean;
  appleLoading?: boolean;
  facebookLoading?: boolean;
  handleGoogleSignIn: () => void;
  handleAppleSignIn?: () => void;
  handleFacebookSignIn?: () => void;
}

export function AuthForm({
  form,
  activeTab,
  formFields,
  loading,
  googleLoading,
  appleLoading,
  facebookLoading,
  handleGoogleSignIn,
  handleAppleSignIn,
  handleFacebookSignIn,
}: AuthFormProps) {
  return (
    <div className="bg-background font-body text-foreground overflow-x-hidden min-h-screen flex flex-col relative">
      <div className="absolute inset-0 z-0 bg-grid-pattern pointer-events-none"></div>
      <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-[100px] pointer-events-none"></div>

      <div className="relative z-10 flex flex-col flex-1 w-full max-w-md mx-auto p-6 justify-center">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(242,13,13,0.4)]">
            <Rocket className="text-white h-9 w-9" />
          </div>
          <h1 className="text-4xl font-bold tracking-tighter mb-1">EATALYFT</h1>
          <h3 className="text-muted-foreground tracking-wide text-sm font-medium uppercase">Mobility Redefined.</h3>
        </div>

        <div className="mb-8">
          <div className="flex border-b border-secondary px-2 justify-between relative">
            <Link
              href="/login"
              className={`flex flex-col items-center justify-center pb-3 pt-2 flex-1 transition-colors ${
                activeTab === 'login'
                  ? 'border-b-2 border-primary text-white'
                  : 'border-b-2 border-transparent text-muted-foreground hover:text-white'
              }`}
            >
              <p className="text-inherit text-sm font-bold tracking-wide uppercase">Log In</p>
            </Link>
            <Link
              href="/signup"
              className={`flex flex-col items-center justify-center pb-3 pt-2 flex-1 transition-colors ${
                activeTab === 'signup'
                  ? 'border-b-2 border-primary text-white'
                  : 'border-b-2 border-transparent text-muted-foreground hover:text-white'
              }`}
            >
              <p className="text-inherit text-sm font-bold tracking-wide uppercase">Sign Up</p>
            </Link>
          </div>
        </div>

        <Form {...form}>
            {formFields}
        </Form>
        
        <div className="relative py-8">
          <Separator className="flex-1" />
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-4 text-muted-foreground font-medium">Or continue with</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <Button variant="outline" className="flex items-center justify-center py-3 h-auto bg-secondary hover:bg-white/5 border-white/5 rounded-lg transition-colors group" onClick={handleGoogleSignIn} disabled={loading || googleLoading}>
             <GoogleLogo className="w-6 h-6" />
          </Button>
          <Button variant="outline" className="flex items-center justify-center py-3 h-auto bg-secondary hover:bg-white/5 border-white/5 rounded-lg transition-colors group" onClick={handleAppleSignIn} disabled={loading || appleLoading}>
            <AppleLogo className="w-6 h-6" />
          </Button>
          <Button variant="outline" className="flex items-center justify-center py-3 h-auto bg-secondary hover:bg-white/5 border-white/5 rounded-lg transition-colors group" onClick={handleFacebookSignIn} disabled={loading || facebookLoading}>
            <FacebookLogo className="w-6 h-6" />
          </Button>
        </div>

        <div className="mt-auto pt-8 text-center">
          <p className="text-xs text-muted-foreground">
            By joining, you agree to our{' '}
            <Link className="text-white hover:underline decoration-primary" href="/terms">
              Terms of Service
            </Link>
            {' '}and{' '}
            <Link className="text-white hover:underline decoration-primary" href="/privacy">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
