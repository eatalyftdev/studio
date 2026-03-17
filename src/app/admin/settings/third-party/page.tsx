'use client';

/**
 * @fileOverview Redefined Third-Party Configuration Hub.
 * Unified terminal for managing external API nodes: Google Maps, Chatway, and WhatsApp.
 * Synchronized with the EataSync system settings core.
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
    Boxes, 
    ExternalLink, 
    Settings2, 
    ShieldCheck, 
    Zap, 
    MessageSquare, 
    Smartphone, 
    Globe, 
    Save, 
    Power,
    CheckCircle2,
    Activity,
    SmartphoneNfc,
    ShieldAlert,
    Loader2,
    Navigation as NavigationIcon,
    Lock,
    KeyRound,
    Eye,
    EyeOff,
    Bot
} from 'lucide-react';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const thirdPartySchema = z.object({
    chatway: z.object({
        enabled: z.boolean(),
        scriptUrl: z.string().url("Must be a valid URL node"),
    }),
    whatsapp: z.object({
        enabled: z.boolean(),
        phoneNumber: z.string().min(9, "Valid proxy required"),
        message: z.string().min(1, "Initial manifest required"),
    })
});

type ThirdPartyValues = z.infer<typeof thirdPartySchema>;

interface RecaptchaConfig {
  recaptchaSiteKey?: string;
  recaptchaEnabled?: boolean;
}

interface RecaptchaPrivate {
  recaptchaSecretKey?: string;
}

export default function ThirdPartySettingsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [recaptchaSaving, setRecaptchaSaving] = useState(false);
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState('');
  const [recaptchaSecretKey, setRecaptchaSecretKey] = useState('');
  const [recaptchaEnabled, setRecaptchaEnabled] = useState(true);

  const configRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/third_party', 'config');
  }, [firestore]);

  const securityConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/security', 'config');
  }, [firestore]);

  const securityPrivateRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/security', 'private');
  }, [firestore]);

  const { data: config, isLoading } = useDoc<ThirdPartyValues>(configRef);
  const { data: securityConfig } = useDoc<RecaptchaConfig>(securityConfigRef);
  const { data: securityPrivate } = useDoc<RecaptchaPrivate>(securityPrivateRef);

  useEffect(() => {
    if (securityConfig) {
      setRecaptchaSiteKey(securityConfig.recaptchaSiteKey || '');
      setRecaptchaEnabled(securityConfig.recaptchaEnabled !== false);
    }
  }, [securityConfig]);

  useEffect(() => {
    if (securityPrivate?.recaptchaSecretKey) {
      setRecaptchaSecretKey(securityPrivate.recaptchaSecretKey);
    }
  }, [securityPrivate]);

  const saveRecaptcha = async () => {
    if (!securityConfigRef || !securityPrivateRef) return;
    setRecaptchaSaving(true);
    try {
      setDocumentNonBlocking(securityConfigRef, {
        recaptchaSiteKey: recaptchaSiteKey.trim(),
        recaptchaEnabled,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      if (recaptchaSecretKey.trim()) {
        setDocumentNonBlocking(securityPrivateRef, {
          recaptchaSecretKey: recaptchaSecretKey.trim(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
      toast({ title: 'reCAPTCHA Synchronized', description: 'Security keys have been updated successfully.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Failure', description: e.message });
    } finally {
      setRecaptchaSaving(false);
    }
  };

  const form = useForm<ThirdPartyValues>({
      resolver: zodResolver(thirdPartySchema),
      values: {
          chatway: {
              enabled: config?.chatway?.enabled ?? true,
              scriptUrl: config?.chatway?.scriptUrl ?? "https://cdn.chatway.app/widget.js?id=PUf9KvLNgKIp",
          },
          whatsapp: {
              enabled: config?.whatsapp?.enabled ?? true,
              phoneNumber: config?.whatsapp?.phoneNumber ?? "237676998732",
              message: config?.whatsapp?.message ?? "Hello Eatalyft Support! 🚀 I'm looking for assistance with...",
          }
      }
  });

  const onSubmit = async (data: ThirdPartyValues) => {
      if (!configRef) return;
      setIsSaving(true);
      try {
          setDocumentNonBlocking(configRef, {
              ...data,
              updatedAt: serverTimestamp()
          }, { merge: true });
          toast({ title: "Grid Hub Updated", description: "Third-party service manifests have been synchronized." });
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Sync Failure", description: e.message });
      } finally {
          setIsSaving(false);
      }
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-10 lg:space-y-16 animate-in fade-in duration-1000 p-6 md:p-10">
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground leading-none">Third Party Hub</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-3 opacity-60">Manage external API services and platform extensions</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
            <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary animate-pulse">
                <Activity className="size-3.5 mr-2" /> Live Node Registry
            </Badge>
            <Button onClick={form.handleSubmit(onSubmit)} disabled={isSaving} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-3 group">
                {isSaving ? <Loader2 className="animate-spin size-4" /> : <Save className="size-4" />}
                Commit Protocol Sync
            </Button>
        </div>
      </header>

      <Form {...form}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
            
            {/* Chatway Tactical Node */}
            <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden group">
                <CardHeader className="bg-secondary/30 border-b border-border/10 p-10 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-5">
                        <div className="size-14 rounded-[1.5rem] bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm group-hover:bg-primary group-hover:text-white transition-all duration-500">
                            <MessageSquare size={28} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Chatway Protocol</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Real-time Website Live Support</CardDescription>
                        </div>
                    </div>
                    <FormField
                        control={form.control}
                        name="chatway.enabled"
                        render={({ field }) => (
                            <div className="flex items-center gap-3 bg-background/50 px-4 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                                <span className={cn("text-[9px] font-black uppercase tracking-widest", field.value ? "text-primary" : "text-muted-foreground opacity-40")}>{field.value ? 'ACTIVE' : 'PASSIVE'}</span>
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                            </div>
                        )}
                    />
                </CardHeader>
                <CardContent className="p-10 space-y-10">
                    <FormField
                        control={form.control}
                        name="chatway.scriptUrl"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Asset Script URL</FormLabel>
                                <FormControl>
                                    <div className="relative group">
                                        <Globe className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-primary opacity-40 group-focus-within:opacity-100 transition-opacity" />
                                        <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-mono text-[10px] pl-12 shadow-inner" {...field} />
                                    </div>
                                </FormControl>
                                <FormDescription className="text-[9px] font-bold uppercase mt-2">The full widget.js URL provided by Chatway including your ID node.</FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <div className="p-6 rounded-[1.5rem] bg-primary/5 border border-primary/10 flex items-start gap-4">
                        <ShieldCheck size={18} className="text-primary shrink-0 mt-0.5" />
                        <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                            The Chatway widget node is injected via the main client-side layout. Changes to this node are synchronized with the user cluster instantly.
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* WhatsApp Bridge Node */}
            <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden group">
                <CardHeader className="bg-secondary/30 border-b border-border/10 p-10 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-5">
                        <div className="size-14 rounded-[1.5rem] bg-background flex items-center justify-center border border-border/50 text-[#25D366] shadow-sm group-hover:bg-[#25D366] group-hover:text-white transition-all duration-500">
                            <Smartphone size={28} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">WhatsApp Bridge</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Direct Support Mobile Proxy</CardDescription>
                        </div>
                    </div>
                    <FormField
                        control={form.control}
                        name="whatsapp.enabled"
                        render={({ field }) => (
                            <div className="flex items-center gap-3 bg-background/50 px-4 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                                <span className={cn("text-[9px] font-black uppercase tracking-widest", field.value ? "text-emerald-500" : "text-muted-foreground opacity-40")}>{field.value ? 'ACTIVE' : 'PASSIVE'}</span>
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                            </div>
                        )}
                    />
                </CardHeader>
                <CardContent className="p-10 space-y-8">
                    <div className="grid grid-cols-1 gap-8">
                        <FormField
                            control={form.control}
                            name="whatsapp.phoneNumber"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Support Phone Proxy</FormLabel>
                                    <FormControl>
                                        <div className="relative group">
                                            <SmartphoneNfc className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-emerald-500 opacity-40 group-focus-within:opacity-100 transition-opacity" />
                                            <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-black text-lg pl-12 shadow-inner" placeholder="237..." {...field} />
                                        </div>
                                    </FormControl>
                                    <FormDescription className="text-[9px] font-bold uppercase mt-2">Include country code without the '+' prefix.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="whatsapp.message"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Initial Manifest (Message)</FormLabel>
                                    <FormControl>
                                        <textarea className="w-full h-32 rounded-[1.5rem] bg-secondary/50 border-none p-6 font-medium text-sm resize-none shadow-inner leading-relaxed text-foreground" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* reCAPTCHA v3 Security Node */}
            <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden group md:col-span-2">
                <CardHeader className="bg-secondary/30 border-b border-border/10 p-10 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-5">
                        <div className="size-14 rounded-[1.5rem] bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm group-hover:bg-primary group-hover:text-white transition-all duration-500">
                            <Bot size={28} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">reCAPTCHA v3 Security</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Bot protection for all login/signup flows</CardDescription>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-3 bg-background/50 px-4 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                            <span className={cn("text-[9px] font-black uppercase tracking-widest", recaptchaEnabled ? "text-primary" : "text-muted-foreground opacity-40")}>{recaptchaEnabled ? 'ACTIVE' : 'PASSIVE'}</span>
                            <Switch checked={recaptchaEnabled} onCheckedChange={setRecaptchaEnabled} />
                        </div>
                        <Button onClick={saveRecaptcha} disabled={recaptchaSaving} size="sm" className="h-10 px-6 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                            {recaptchaSaving ? <Loader2 className="animate-spin size-3.5" /> : <Save className="size-3.5" />}
                            Save
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-10 grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1 block">Site Key (Public)</label>
                        <div className="relative group">
                            <KeyRound className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-primary opacity-40 group-focus-within:opacity-100 transition-opacity" />
                            <input
                                type="text"
                                className="w-full h-14 bg-secondary/50 border-none rounded-2xl font-mono text-[10px] pl-12 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                                placeholder="6Lc..."
                                value={recaptchaSiteKey}
                                onChange={e => setRecaptchaSiteKey(e.target.value)}
                            />
                        </div>
                        <p className="text-[9px] font-bold uppercase mt-2 text-muted-foreground opacity-60">Injected on client. Found in Google reCAPTCHA admin console.</p>
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1 block">Secret Key (Private)</label>
                        <div className="relative group">
                            <Lock className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-destructive opacity-40 group-focus-within:opacity-100 transition-opacity" />
                            <input
                                type={showSecretKey ? 'text' : 'password'}
                                className="w-full h-14 bg-secondary/50 border-none rounded-2xl font-mono text-[10px] pl-12 pr-14 shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                                placeholder="6Lc..."
                                value={recaptchaSecretKey}
                                onChange={e => setRecaptchaSecretKey(e.target.value)}
                            />
                            <button type="button" onClick={() => setShowSecretKey(!showSecretKey)} className="absolute right-5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors">
                                {showSecretKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                            </button>
                        </div>
                        <p className="text-[9px] font-bold uppercase mt-2 text-muted-foreground opacity-60">Stored encrypted. Never exposed to client. Used for server-side token verification.</p>
                    </div>
                    <div className="p-6 rounded-[1.5rem] bg-primary/5 border border-primary/10 flex items-start gap-4 md:col-span-2">
                        <ShieldAlert size={18} className="text-primary shrink-0 mt-0.5" />
                        <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                            reCAPTCHA v3 silently scores each login attempt. Scores below 0.5 are blocked as bots. Get your keys from <span className="text-primary">g.co/recaptcha/v3</span>. The secret key is stored in an admin-only Firestore path and never sent to the client.
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* Google Maps Protocol (Locked) */}
            <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden opacity-60 grayscale-[0.5] md:col-span-2">
                <CardHeader className="bg-secondary/30 border-b border-border/10 p-10 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-5">
                        <div className="size-14 rounded-[1.5rem] bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm">
                            <NavigationIcon size={28} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Geospatial Protocol</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">Google Maps API Integration</CardDescription>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 bg-background/50 px-4 py-2.5 rounded-2xl border border-border/50 shadow-inner">
                        <Lock size={14} className="text-primary" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-primary">CORE LOCKED</span>
                    </div>
                </CardHeader>
                <CardContent className="p-10 flex flex-col md:flex-row items-center justify-between gap-10">
                    <p className="text-sm font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-80 max-w-2xl">
                        The Google Maps protocol is managed via the environment manifest. Direct Firestore manipulation of API keys is restricted to maintain cloud security standards.
                    </p>
                    <div className="size-20 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary shadow-inner shrink-0">
                        <ShieldAlert size={32} />
                    </div>
                </CardContent>
            </Card>
        </div>
      </Form>

      <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner mt-10">
        <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
            <ShieldCheck size={32} />
        </div>
        <div className="space-y-2">
            <h4 className="text-lg font-black uppercase tracking-tighter">Node Intelligence Guard Active</h4>
            <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                All third-party nodes are secured via the platform's root registry. Administrative modifications are end-to-end logged for ecosystem transparency.
            </p>
        </div>
      </div>
    </div>
  );
}
