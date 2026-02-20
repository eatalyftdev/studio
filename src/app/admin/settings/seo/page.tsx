
'use client';

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { useAdmin } from '@/hooks/use-admin';
import { useDoc, useFirestore, setDocumentNonBlocking, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Globe, Search, Image as ImageIcon, Twitter, Camera, Loader2, Rocket, ShieldCheck, ChevronRight, ShieldAlert } from 'lucide-react';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import Image from 'next/image';

const seoSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().min(10, 'Description is too short'),
  keywords: z.string().min(1, 'Keywords are required'),
  ogImage: z.string().optional().or(z.literal('')),
  logoUrl: z.string().optional().or(z.literal('')),
  faviconUrl: z.string().optional().or(z.literal('')),
  twitterHandle: z.string().optional().or(z.literal('')),
});

type SeoFormValue = z.infer<typeof seoSchema>;

export default function SeoSettingsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  const firestore = useFirestore();
  const { uploadFile, isUploading } = useS3Upload();

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/seo', 'config');
  }, [firestore]);

  const { data: seoSettings, isLoading } = useDoc<SeoFormValue>(settingsRef);
  
  const form = useForm<SeoFormValue>({
    resolver: zodResolver(seoSchema),
    values: {
        title: seoSettings?.title || 'Eatalyft Horizon | One App, Infinite Moves',
        description: seoSettings?.description || 'The all-in-one ecosystem for ride-hailing, food delivery, and smart services.',
        keywords: seoSettings?.keywords || 'ride-hailing, food delivery, cameroon, logistics',
        ogImage: seoSettings?.ogImage || '',
        logoUrl: seoSettings?.logoUrl || '',
        faviconUrl: seoSettings?.faviconUrl || '',
        twitterHandle: seoSettings?.twitterHandle || '@eatalyft',
    },
  });

  const isAuthorizedHost = (url?: string) => {
      if (!url || !url.startsWith('http')) return false;
      const authorized = ['placehold.co', 'images.unsplash.com', 'picsum.photos', 'lh3.googleusercontent.com', 'github.com', 'raw.githubusercontent.com', 'amazonaws.com'];
      try {
          const hostname = new URL(url).hostname;
          return authorized.some(h => hostname.endsWith(h));
      } catch {
          return false;
      }
  };

  const handleAssetUpload = async (field: 'logoUrl' | 'faviconUrl' | 'ogImage', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const result = await uploadFile(file, 'system');
      if (result) {
          form.setValue(field, result.publicUrl, { shouldDirty: true });
          toast({ title: "Asset Synchronized", description: `${field.replace('Url', '')} node updated in local state.` });
      }
  };

  const onSubmit = async (data: SeoFormValue) => {
    if (!settingsRef || !isAdmin) return;

    setDocumentNonBlocking(settingsRef, {
        ...data,
        updatedAt: serverTimestamp(),
    }, { merge: true });

    toast({ 
        title: "SEO Manifest Synchronized", 
        description: "Your global metadata and branding nodes have been updated across the grid." 
    });
  };

  if (isLoading) return <LoadingSpinner />;

  const logoUrl = form.watch('logoUrl');
  const faviconUrl = form.watch('faviconUrl');
  const ogImageUrl = form.watch('ogImage');

  return (
    <div className="flex-1 space-y-8 p-4 pt-6 md:p-10 animate-in fade-in duration-1000">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                <Globe size={28} />
            </div>
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">SEO & Branding</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1 opacity-60">Global Identity Synchronization</p>
            </div>
        </div>
        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            disabled={form.formState.isSubmitting || !isAdmin || isUploading}
            className="h-14 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]"
        >
            {form.formState.isSubmitting ? 'Syncing...' : 'Synchronize Identity'}
        </Button>
      </div>
      
      <Form {...form}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          <div className="lg:col-span-8 space-y-8">
            <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
                    <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                        <Search className="text-primary size-5" /> Meta Protocol
                    </CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Configure primary search engine manifests</CardDescription>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    <FormField
                        control={form.control}
                        name="title"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Meta Title Node</FormLabel>
                            <FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" {...field} placeholder="Eatalyft Horizon | One App, Infinite Moves" /></FormControl>
                            <FormDescription className="text-[10px] font-bold uppercase">Optimal length: 50-60 characters.</FormDescription>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Meta Description Manifest</FormLabel>
                            <FormControl><Textarea className="rounded-2xl bg-secondary/50 border-none font-medium p-6 shadow-inner resize-none leading-relaxed" {...field} placeholder="Describe your service..." rows={4} /></FormControl>
                            <FormDescription className="text-[10px] font-bold uppercase">Optimal length: 150-160 characters.</FormDescription>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="keywords"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Keyword Taxonomy</FormLabel>
                            <FormControl><Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner" {...field} placeholder="e.g. logistics, delivery, ride-hailing" /></FormControl>
                            <FormDescription className="text-[10px] font-bold uppercase">Comma-separated list of nodes.</FormDescription>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
                    <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                        <ImageIcon className="text-primary size-5" /> Media Synchronization
                    </CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Deploy global branding assets to S3</CardDescription>
                </CardHeader>
                <CardContent className="p-8 space-y-10">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Corporate Logo</Label>
                            <div className="relative group aspect-square max-w-[200px] rounded-[2rem] bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                                {isAuthorizedHost(logoUrl) ? (
                                    <Image src={logoUrl!} alt="Logo Preview" fill className="object-contain p-6" unoptimized />
                                ) : (
                                    <div className="flex flex-col items-center gap-2 opacity-20">
                                        <Rocket size={32} />
                                        <span className="text-[8px] font-black uppercase">No Node</span>
                                    </div>
                                )}
                                <input type="file" id="logo-upload" className="sr-only" onChange={(e) => handleAssetUpload('logoUrl', e)} accept="image/*" />
                                <Label htmlFor="logo-upload" className="absolute inset-0 z-20 cursor-pointer"></Label>
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={24} className="text-white" />}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Site Favicon</Label>
                            <div className="relative group size-32 rounded-2xl bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                                {isAuthorizedHost(faviconUrl) ? (
                                    <Image src={faviconUrl!} alt="Favicon Preview" fill className="object-contain p-4" unoptimized />
                                ) : (
                                    <div className="flex flex-col items-center gap-2 opacity-20">
                                        <Globe size={24} />
                                        <span className="text-[8px] font-black uppercase text-center leading-none">No <br/> Favicon</span>
                                    </div>
                                )}
                                <input type="file" id="favicon-upload" className="sr-only" onChange={(e) => handleAssetUpload('faviconUrl', e)} accept="image/*" />
                                <Label htmlFor="favicon-upload" className="absolute inset-0 z-20 cursor-pointer"></Label>
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={20} className="text-white" />}
                                </div>
                            </div>
                        </div>
                    </div>

                    <FormField
                        control={form.control}
                        name="ogImage"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Social Share Media (OG Image)</FormLabel>
                            <div className="flex flex-col gap-4">
                                <div className="relative group aspect-video w-full rounded-[2rem] bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                                    {field.value && isAuthorizedHost(field.value) ? (
                                        <Image src={field.value} alt="OG Preview" fill className="object-cover opacity-60 group-hover:opacity-100 transition-all" unoptimized />
                                    ) : (
                                        <div className="flex flex-col items-center gap-3 text-muted-foreground opacity-20">
                                            <ImageIcon size={48} />
                                            <span className="text-[8px] font-black uppercase tracking-[0.2em]">Asset Pending</span>
                                        </div>
                                    )}
                                    <input type="file" id="og-upload" className="sr-only" onChange={(e) => handleAssetUpload('ogImage', e)} accept="image/*" />
                                    <Label htmlFor="og-upload" className="absolute inset-0 z-20 cursor-pointer"></Label>
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                                        {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={32} className="text-white" />}
                                        <span className="text-[10px] font-black text-white uppercase tracking-widest">Authorize Visual Sync</span>
                                    </div>
                                </div>
                                <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-[10px] px-6" {...field} placeholder="https://..." /></FormControl>
                            </div>
                            <FormDescription className="text-[10px] font-bold uppercase">Recommended size: 1200x630 pixels.</FormDescription>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
            </Card>
          </div>

          <aside className="lg:col-span-4 space-y-8 lg:sticky lg:top-28">
            <Card className="border-none shadow-xl bg-card rounded-[2.5rem] overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <CardTitle className="text-sm font-black uppercase tracking-widest opacity-60">Search Preview</CardTitle>
                </CardHeader>
                <CardContent className="p-8">
                    <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-inner space-y-3 text-black">
                        <p className="text-[#1a0dab] text-xl font-bold leading-tight truncate">{form.watch('title') || 'Page Title Node'}</p>
                        <p className="text-[#006621] text-xs font-medium truncate flex items-center gap-1">
                            https://eatalyft.cm <ChevronRight size={10} /> hub
                        </p>
                        <p className="text-[#545454] text-xs leading-relaxed line-clamp-3 font-medium">
                            {form.watch('description') || 'Initialize your meta description to visualize the ecosystem entry point in search results.'}
                        </p>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-none shadow-xl bg-[#1c2434] text-white rounded-[2.5rem] overflow-hidden group">
                <CardContent className="p-8 space-y-6">
                    <div className="size-14 rounded-2xl bg-white/10 flex items-center justify-center shadow-xl border border-white/10 transition-transform group-hover:rotate-6 duration-700">
                        <Twitter className="size-7 text-primary fill-primary" />
                    </div>
                    <FormField
                        control={form.control}
                        name="twitterHandle"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1 text-white/60">Social Protocol (@)</FormLabel>
                            <FormControl><Input className="h-14 bg-white/5 border-none rounded-2xl font-bold px-6 text-white shadow-inner" {...field} placeholder="@eatalyft" /></FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
            </Card>

            <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <ShieldCheck size={24} />
                </div>
                <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Protocol Active</h4>
                <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                    SEO changes are synchronized with the metadata engine. Search indices may take 24-48 hours to reflect update nodes.
                </p>
            </div>
          </aside>
        </div>
      </Form>
    </div>
  );
}
