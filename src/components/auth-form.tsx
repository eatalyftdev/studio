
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
  heroSubtitle = "One App, Infinite Moves."
}: AuthFormProps) {
  return (
    <div className="flex min-h-svh w-full bg-background font-display overflow-hidden">
      {/* Form Side */}
      <div className="flex flex-1 flex-col justify-center px-6 py-8 lg:py-12 lg:px-12 xl:px-24 bg-background z-10 overflow-y-auto">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-8 lg:hidden">
             <div className="flex items-center gap-2">
                <div className="size-10 bg-primary rounded-lg flex items-center justify-center">
                    <Rocket className="text-white size-6" />
                </div>
                <h1 className="text-xl font-black tracking-tighter uppercase">{heroTitle}</h1>
             </div>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl lg:text-3xl font-black tracking-tight text-foreground">{title}</h2>
            <p className="text-muted-foreground mt-1 text-sm lg:text-base font-medium">{subtitle}</p>
          </div>

          <div className="mb-6 lg:mb-8">
            <div className="flex border-b border-border">
              <Link
                href="/login"
                className={cn(
                  "pb-3 px-4 lg:px-6 text-xs lg:text-sm font-bold uppercase tracking-widest transition-all border-b-2",
                  activeTab === 'login' ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className={cn(
                  "pb-3 px-4 lg:px-6 text-xs lg:text-sm font-bold uppercase tracking-widest transition-all border-b-2",
                  activeTab === 'signup' ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                Sign Up
              </Link>
            </div>
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Button variant="outline" onClick={handleGoogleSignIn} disabled={googleLoading} className="h-11 lg:h-12 border-border/50 hover:bg-secondary">
                <GoogleLogo className="size-5" />
                <span className="sm:hidden ml-2 font-bold text-xs">Google</span>
              </Button>
              <Button variant="outline" onClick={handleAppleSignIn} disabled={appleLoading} className="h-11 lg:h-12 border-border/50 hover:bg-secondary">
                <AppleLogo className="size-5" />
                <span className="sm:hidden ml-2 font-bold text-xs">Apple</span>
              </Button>
              <Button variant="outline" onClick={handleFacebookSignIn} disabled={facebookLoading} className="h-11 lg:h-12 border-border/50 hover:bg-secondary">
                <FacebookLogo className="size-5" />
                <span className="sm:hidden ml-2 font-bold text-xs">Facebook</span>
              </Button>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <Separator className="w-full" />
              </div>
              <div className="relative flex justify-center text-[10px] lg:text-xs uppercase">
                <span className="bg-background px-4 text-muted-foreground font-bold tracking-widest">Or with email</span>
              </div>
            </div>

            <div className="w-full">
              <Form {...form}>
                {formFields}
              </Form>
            </div>
          </div>

          <div className="mt-8 text-center">
            <p className="text-[10px] lg:text-xs text-muted-foreground">
              By continuing, you agree to our{' '}
              <Link href="/terms" className="text-primary hover:underline font-bold">Terms</Link>
              {' '}and{' '}
              <Link href="/privacy" className="text-primary hover:underline font-bold">Privacy Policy</Link>.
            </p>
          </div>
        </div>
      </div>

      {/* Branding Side */}
      <div className="hidden lg:flex flex-1 relative bg-[#1c2434] overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent z-0"></div>
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2"></div>
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-primary/5 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2"></div>
        
        <div className="relative z-10 flex flex-col items-center justify-center w-full p-12 text-center">
          <div className="mb-12">
            <div className="size-20 lg:size-24 bg-primary rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-primary/40 rotate-3 transition-transform hover:rotate-0 duration-500">
                <Rocket className="text-white size-10 lg:size-12" />
            </div>
            <h2 className="text-4xl lg:text-5xl font-black tracking-tighter text-white uppercase leading-none">{heroTitle}</h2>
            <p className="text-primary font-bold tracking-[0.3em] uppercase mt-4 text-xs lg:text-sm">{heroSubtitle}</p>
          </div>
          
          <div className="max-w-md">
            <p className="text-slate-400 text-base lg:text-lg font-medium leading-relaxed">
              Experience the next generation of integrated smart mobility. One tap to unlock a world of convenience.
            </p>
          </div>

          <div className="mt-12 lg:mt-16 grid grid-cols-2 gap-4 w-full max-w-sm">
            <div className="bg-white/5 border border-white/10 backdrop-blur-md p-4 rounded-2xl">
                <ShieldCheck className="text-primary size-6 mb-2" />
                <p className="text-white font-bold text-sm uppercase tracking-wide">Secure</p>
                <p className="text-slate-500 text-[10px] font-bold mt-1 uppercase tracking-tighter">End-to-End Encryption</p>
            </div>
            <div className="bg-white/5 border border-white/10 backdrop-blur-md p-4 rounded-2xl">
                <Rocket className="text-primary size-6 mb-2" />
                <p className="text-white font-bold text-sm uppercase tracking-wide">Fast</p>
                <p className="text-slate-500 text-[10px] font-bold mt-1 uppercase tracking-tighter">Real-time Operations</p>
            </div>
          </div>
        </div>
        
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-slate-600 text-[10px] font-black uppercase tracking-[0.4em] opacity-50">
            © {new Date().getFullYear()} EATALYFT TECHNOLOGIES
        </div>
      </div>
    </div>
  );
}
