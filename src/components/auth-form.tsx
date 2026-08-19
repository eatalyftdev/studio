'use client';

import Link from 'next/link';
import { UseFormReturn } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { GoogleLogo, AppleLogo, FacebookLogo } from '@/components/icons';
import { Button } from './ui/button';
import { Rocket, ShieldCheck, ArrowRight, Loader2 } from 'lucide-react';
import { Separator } from './ui/separator';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';
import { PasswordRequirementsAlert } from '@/components/shadcn-space/alert/alert-01';

interface AuthFormProps {
  form: UseFormReturn<any>;
  activeTab: 'login' | 'signup';
  formFields: React.ReactNode;
  loading: boolean;
  googleLoading?: boolean;
  appleLoading?: boolean;
  facebookLoading?: boolean;
  handleGoogleSignIn?: () => void;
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
  googleLoading = false,
  appleLoading = false,
  facebookLoading = false,
  handleGoogleSignIn,
  handleAppleSignIn,
  handleFacebookSignIn,
  title,
  subtitle,
  heroTitle = "EATALYFT TECHNOLOGIES",
  heroSubtitle = "One App, Infinite Moves.",
  loginUrl,
  signupUrl
}: AuthFormProps) {
  const hasSocial = !!(handleGoogleSignIn || handleAppleSignIn || handleFacebookSignIn);
  const password = activeTab === 'signup' ? String(form.watch('password') ?? '') : '';
  const confirmPassword = activeTab === 'signup' ? String(form.watch('confirmPassword') ?? '') : '';
  const showConfirmMatch = Object.prototype.hasOwnProperty.call(form.getValues(), 'confirmPassword');

  return (
    <div className="flex min-h-dvh w-full bg-background font-display overflow-x-hidden">
      {/* Form Side - Fluid container that centers content on all screen sizes */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 md:px-16 lg:px-20 xl:px-24 bg-background z-10 overflow-y-auto">
        <div className="w-full max-w-lg mx-auto py-4">
          
          {/* Responsive Branding: Hidden on XL desktop as the hero side takes over */}
          <div className="mb-12 xl:hidden">
             <div className="flex items-center gap-4">
                <div className="size-14 bg-primary rounded-2xl flex items-center justify-center shadow-xl shadow-primary/20 shrink-0">
                    <Rocket className="text-white size-8" />
                </div>
                <div className="min-w-0">
                    <h1 className="text-2xl font-black tracking-tighter uppercase leading-none truncate">{heroTitle}</h1>
                    <p className="text-[10px] font-bold text-primary tracking-[0.2em] uppercase mt-1.5 truncate">{heroSubtitle}</p>
                </div>
             </div>
          </div>

          <div className="mb-10 space-y-3">
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-foreground leading-none">{title}</h2>
            <p className="text-muted-foreground text-base md:text-lg font-medium leading-relaxed">{subtitle}</p>
          </div>

          {(loginUrl || signupUrl) && (
            <div className="mb-10">
              <div className="flex border-b border-border">
                {loginUrl && (
                  <Link
                    href={loginUrl}
                    className={cn(
                      "pb-4 px-8 text-sm font-black uppercase tracking-widest transition-all border-b-2",
                      activeTab === 'login' ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Sign In
                  </Link>
                )}
                {signupUrl && (
                  <Link
                    href={signupUrl}
                    className={cn(
                      "pb-4 px-8 text-sm font-black uppercase tracking-widest transition-all border-b-2",
                      activeTab === 'signup' ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Sign Up
                  </Link>
                )}
              </div>
            </div>
          )}


          <div className="space-y-8">
            {hasSocial && (
              <>
                <div className="grid grid-cols-3 gap-4">
                  {handleGoogleSignIn && (
                    <Button 
                      variant="outline" 
                      onClick={handleGoogleSignIn} 
                      disabled={googleLoading} 
                      className="h-14 border-border/50 hover:bg-secondary rounded-xl transition-all active:scale-95 shadow-sm"
                    >
                      {googleLoading ? <Loader2 className="animate-spin text-primary" /> : <GoogleLogo className="size-6" />}
                    </Button>
                  )}
                  
                  {handleAppleSignIn && (
                    <Button variant="outline" onClick={handleAppleSignIn} disabled={appleLoading} className="h-14 border-border/50 rounded-xl">
                      <AppleLogo className="size-6" />
                    </Button>
                  )}

                  {handleFacebookSignIn && (
                    <Button variant="outline" onClick={handleFacebookSignIn} disabled={facebookLoading} className="h-14 border-border/50 rounded-xl">
                      <FacebookLogo className="size-6" />
                    </Button>
                  )}
                </div>

                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <Separator className="w-full" />
                  </div>
                  <div className="relative flex justify-center text-[10px] uppercase">
                    <span className="bg-background px-6 text-muted-foreground font-black tracking-widest">Or synchronize with credentials</span>
                  </div>
                </div>
              </>
            )}

            <div className="w-full">
              <Form {...form}>
                {formFields}
                {activeTab === 'signup' && password && (
                  <PasswordRequirementsAlert
                    password={password}
                    confirmPassword={confirmPassword}
                    showConfirmMatch={showConfirmMatch}
                  />
                )}
              </Form>
            </div>
          </div>

          <div className="mt-16 text-center">
            <p className="text-[10px] lg:text-xs text-muted-foreground uppercase font-black tracking-widest opacity-40">
              Encrypted by Eatalyft Security Core
            </p>
            <div className="mt-4 flex justify-center gap-6">
              <Link href="/terms" className="text-[10px] font-black hover:text-primary uppercase tracking-widest transition-colors">Terms</Link>
              <Link href="/privacy" className="text-[10px] font-black hover:text-primary uppercase tracking-widest transition-colors">Privacy</Link>
            </div>
          </div>
        </div>
      </div>

      {/* Branding Side - Wide Desktop Only (XL and up) */}
      <div className="hidden xl:flex flex-1 relative bg-[#1c2434] overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent z-0"></div>
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/10 rounded-full blur-[140px] -translate-y-1/3 translate-x-1/3"></div>
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] translate-y-1/3 -translate-x-1/3"></div>
        
        <div className="relative z-10 flex flex-col items-center justify-center w-full p-20 text-center">
          <div className="mb-16">
            <div className="size-28 bg-primary rounded-[2rem] flex items-center justify-center mx-auto mb-10 shadow-2xl shadow-primary/40 rotate-3 transition-transform hover:rotate-0 duration-700 ease-in-out cursor-none">
                <Rocket className="text-white size-14" />
            </div>
            <h2 className="text-5xl lg:text-6xl font-black tracking-tighter text-white uppercase leading-none text-balance">{heroTitle}</h2>
            <p className="text-primary font-bold tracking-[0.4em] uppercase mt-6 text-base">{heroSubtitle}</p>
          </div>
          
          <div className="max-w-lg">
            <p className="text-slate-400 text-xl font-medium leading-relaxed">
              Experience the next generation of integrated smart mobility. One tap to unlock a world of convenience.
            </p>
          </div>

          <div className="mt-20 grid grid-cols-2 gap-6 w-full max-w-md">
            <div className="bg-white/5 border border-white/10 backdrop-blur-md p-8 rounded-[2rem] hover:bg-white/10 transition-all group">
                <ShieldCheck className="text-primary size-10 mb-4 group-hover:scale-110 transition-transform" />
                <p className="text-white font-black text-lg uppercase tracking-tight">Secure Node</p>
                <p className="text-slate-500 text-[10px] font-black mt-2 uppercase tracking-widest">End-to-End Auth</p>
            </div>
            <div className="bg-white/5 border border-white/10 backdrop-blur-md p-8 rounded-[2rem] hover:bg-white/10 transition-all group">
                <Rocket className="text-primary size-10 mb-4 group-hover:scale-110 transition-transform" />
                <p className="text-white font-black text-lg uppercase tracking-tight">Real-Time</p>
                <p className="text-slate-500 text-[10px] font-black mt-2 uppercase tracking-widest">Grid Synchronization</p>
            </div>
          </div>
        </div>
        
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 text-slate-600 text-[10px] font-black uppercase tracking-[0.5em] opacity-40 whitespace-nowrap">
            © {new Date().getFullYear()} EATALYFT TECHNOLOGIES
        </div>
      </div>
    </div>
  );
}
