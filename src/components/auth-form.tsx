'use client';

import Link from 'next/link';
import { UseFormReturn } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { GoogleLogo, AppleLogo, FacebookLogo } from '@/components/icons';
import { Button } from './ui/button';
import { Rocket, ShieldCheck, ArrowRight } from 'lucide-react';
import { Separator } from './ui/separator';
import { cn } from '@/lib/utils';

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
  title: string;
  subtitle: string;
  heroTitle?: string;
  heroSubtitle?: string;
  loginUrl?: string;
  signupUrl?: string;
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
  title,
  subtitle,
  heroTitle = "EATALYFT HORIZON",
  heroSubtitle = "One App, Infinite Moves.",
  loginUrl = "/login",
  signupUrl = "/signup"
}: AuthFormProps) {
  return (
    <div className="flex min-h-dvh w-full bg-background font-display overflow-x-hidden">
      {/* Form Side - Center focus on mobile/tablet */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 md:px-12 lg:px-16 xl:px-24 bg-background z-10 overflow-y-auto">
        <div className="w-full max-w-md mx-auto py-8">
          {/* Mobile/Tablet Role Branding */}
          <div className="mb-10 xl:hidden">
             <div className="flex items-center gap-3">
                <div className="size-12 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                    <Rocket className="text-white size-7" />
                </div>
                <div>
                    <h1 className="text-xl font-black tracking-tighter uppercase leading-none">{heroTitle}</h1>
                    <p className="text-[10px] font-bold text-primary tracking-[0.2em] uppercase mt-1">{heroSubtitle}</p>
                </div>
             </div>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-black tracking-tight text-foreground">{title}</h2>
            <p className="text-muted-foreground mt-2 text-sm lg:text-base font-medium">{subtitle}</p>
          </div>

          <div className="mb-8">
            <div className="flex border-b border-border">
              <Link
                href={loginUrl}
                className={cn(
                  "pb-3 px-6 text-sm font-bold uppercase tracking-widest transition-all border-b-2",
                  activeTab === 'login' ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                Sign In
              </Link>
              {signupUrl && (
                <Link
                  href={signupUrl}
                  className={cn(
                    "pb-3 px-6 text-sm font-bold uppercase tracking-widest transition-all border-b-2",
                    activeTab === 'signup' ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Sign Up
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-3">
              <Button variant="outline" onClick={handleGoogleSignIn} disabled={googleLoading} className="h-12 border-border/50 hover:bg-secondary">
                <GoogleLogo className="size-5" />
              </Button>
              <Button variant="outline" onClick={handleAppleSignIn} disabled={appleLoading} className="h-12 border-border/50 hover:bg-secondary">
                <AppleLogo className="size-5" />
              </Button>
              <Button variant="outline" onClick={handleFacebookSignIn} disabled={facebookLoading} className="h-12 border-border/50 hover:bg-secondary">
                <FacebookLogo className="size-5" />
              </Button>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <Separator className="w-full" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase">
                <span className="bg-background px-4 text-muted-foreground font-bold tracking-widest">Or with email</span>
              </div>
            </div>

            <div className="w-full">
              <Form {...form}>
                {formFields}
              </Form>
            </div>
          </div>

          <div className="mt-12 text-center">
            <p className="text-[10px] lg:text-xs text-muted-foreground">
              By continuing, you agree to our{' '}
              <Link href="/terms" className="text-primary hover:underline font-bold">Terms</Link>
              {' '}and{' '}
              <Link href="/privacy" className="text-primary hover:underline font-bold">Privacy Policy</Link>.
            </p>
          </div>
        </div>
      </div>

      {/* Branding Side - Wide Desktop Only */}
      <div className="hidden xl:flex flex-1 relative bg-[#1c2434] overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent z-0"></div>
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2"></div>
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-primary/5 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2"></div>
        
        <div className="relative z-10 flex flex-col items-center justify-center w-full p-16 text-center">
          <div className="mb-12">
            <div className="size-24 bg-primary rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-primary/40 rotate-3 transition-transform hover:rotate-0 duration-500">
                <Rocket className="text-white size-12" />
            </div>
            <h2 className="text-4xl lg:text-5xl font-black tracking-tighter text-white uppercase leading-none text-balance">{heroTitle}</h2>
            <p className="text-primary font-bold tracking-[0.3em] uppercase mt-4 text-sm">{heroSubtitle}</p>
          </div>
          
          <div className="max-w-md">
            <p className="text-slate-400 text-lg font-medium leading-relaxed">
              Experience the next generation of integrated smart mobility. One tap to unlock a world of convenience.
            </p>
          </div>

          <div className="mt-16 grid grid-cols-2 gap-4 w-full max-w-sm">
            <div className="bg-white/5 border border-white/10 backdrop-blur-md p-5 rounded-2xl">
                <ShieldCheck className="text-primary size-6 mb-2" />
                <p className="text-white font-bold text-sm uppercase tracking-wide">Secure</p>
                <p className="text-slate-500 text-[10px] font-bold mt-1 uppercase tracking-tighter">End-to-End Encryption</p>
            </div>
            <div className="bg-white/5 border border-white/10 backdrop-blur-md p-5 rounded-2xl">
                <Rocket className="text-primary size-6 mb-2" />
                <p className="text-white font-bold text-sm uppercase tracking-wide">Fast</p>
                <p className="text-slate-500 text-[10px] font-bold mt-1 uppercase tracking-tighter">Real-time Operations</p>
            </div>
          </div>
        </div>
        
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-slate-600 text-[10px] font-black uppercase tracking-[0.4em] opacity-50 whitespace-nowrap">
            © {new Date().getFullYear()} EATALYFT TECHNOLOGIES
        </div>
      </div>
    </div>
  );
}