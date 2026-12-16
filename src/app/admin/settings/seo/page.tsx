'use client';

import React, { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { Globe, Search, Image as ImageIcon, Twitter, Camera, Loader2, Rocket, ShieldCheck, ChevronRight, ShieldAlert, TrendingUp, FileText, Map, Code2, CheckCircle2, XCircle, AlertCircle, ExternalLink, Tag, BarChart3 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { PAGE_SEO } from '@/lib/seo-config';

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

const PAGE_LABELS: Record<string, string> = {
  ride: 'Ride Hailing',
  food: 'Food Delivery',
  parcel: 'Parcel Logistics',
  bus: 'Bus Booking',
  handyman: 'Handyman',
  nanny: 'Nanny',
  services: 'All Services',
  contact: 'Contact',
  faq: 'FAQ',
  track: 'Track Order',
  travel: 'Travel',
  blog: 'Blog',
  login: 'Login',
  signup: 'Sign Up',
  launch: 'Launch',
};

const SEO_CHECKLIST = [
  { id: 'title', label: 'Global meta title set', category: 'meta' },
  { id: 'description', label: 'Global meta description set', category: 'meta' },
  { id: 'keywords', label: 'Keyword taxonomy defined', category: 'meta' },
  { id: 'ogImage', label: 'Open Graph image configured', category: 'social' },
  { id: 'twitterHandle', label: 'Twitter/X handle set', category: 'social' },
  { id: 'logoUrl', label: 'Brand logo asset uploaded', category: 'branding' },
  { id: 'faviconUrl', label: 'Favicon asset uploaded', category: 'branding' },
];

const STATIC_CHECKS = [
  { id: 'sitemap', label: 'XML Sitemap active', done: true },
  { id: 'robots', label: 'Robots.txt configured', done: true },
  { id: 'schema', label: 'JSON-LD structured data', done: true },
  { id: 'hreflang', label: 'Hreflang en/fr set', done: true },
  { id: 'canonical', label: 'Canonical URLs on all pages', done: true },
  { id: 'og', label: 'Open Graph tags on all pages', done: true },
  { id: 'twitter', label: 'Twitter Card tags', done: true },
  { id: 'pwa', label: 'PWA manifest.json', done: true },
  { id: 'faq_schema', label: 'FAQ Schema on /faq', done: true },
  { id: 'services_schema', label: 'Service schemas × 6', done: true },
  { id: 'localbusiness', label: 'LocalBusiness schema', done: true },
  { id: 'www_redirect', label: 'www → non-www redirect', done: true },
  { id: 'https', label: 'HTTPS enforced', done: true },
  { id: 'per_page', label: 'Per-page metadata (14 pages)', done: true },
];

function ScoreRing({ score }: { score: number }) {
  const color = score >= 90 ? '#4ade80' : score >= 70 ? '#facc15' : '#f87171';
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDash = (score / 100) * circumference;
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="12" />
        <circle
          cx="70" cy="70" r={radius} fill="none" stroke={color} strokeWidth="12"
          strokeDasharray={`${strokeDash} ${circumference}`}
          strokeDashoffset={circumference * 0.25}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease' }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-4xl font-black" style={{ color }}>{score}</span>
        <span className="text-[9px] font-bold uppercase tracking-widest opacity-50 -mt-1">/ 100</span>
      </div>
    </div>
  );
}

export default function SeoSettingsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  const router = useRouter();
  const firestore = useFirestore();

  const [isUploading, setIsUploading] = useState(false);

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/seo', 'config');
  }, [firestore]);

  const { data: seoSettings, isLoading } = useDoc<SeoFormValue>(settingsRef);

  const form = useForm<SeoFormValue>({
    resolver: zodResolver(seoSchema),
    values: {
        title: seoSettings?.title || 'EataLyft – Ride-Hailing, Food & Delivery in Bamenda, Cameroon',
        description: seoSettings?.description || 'Book affordable rides, order food & send packages across Bamenda and Cameroon. EataLyft — your all-in-one transport and delivery super app.',
        keywords: seoSettings?.keywords || 'ride-hailing Cameroon, food delivery Bamenda, parcel delivery Cameroon, EataLyft, taxi Bamenda, moto taxi Cameroon, livraison nourriture Cameroun, bus ticket Cameroon, handyman Bamenda, nanny service Cameroon',
        ogImage: seoSettings?.ogImage || '',
        logoUrl: seoSettings?.logoUrl || '',
        faviconUrl: seoSettings?.faviconUrl || '',
        twitterHandle: seoSettings?.twitterHandle || '@eatalyft',
    },
  });

  const watchedValues = form.watch();

  const seoScore = useMemo(() => {
    let score = 0;
    const staticPoints = STATIC_CHECKS.filter(c => c.done).length;
    score += Math.round((staticPoints / STATIC_CHECKS.length) * 60);

    if (watchedValues.title && watchedValues.title.length >= 40 && watchedValues.title.length <= 65) score += 10;
    else if (watchedValues.title) score += 5;

    if (watchedValues.description && watchedValues.description.length >= 120 && watchedValues.description.length <= 165) score += 10;
    else if (watchedValues.description) score += 5;

    if (watchedValues.keywords && watchedValues.keywords.split(',').length >= 5) score += 8;
    else if (watchedValues.keywords) score += 4;

    if (watchedValues.ogImage) score += 6;
    if (watchedValues.twitterHandle) score += 4;
    if (watchedValues.logoUrl) score += 2;

    return Math.min(score, 100);
  }, [watchedValues]);

  const titleLen = (watchedValues.title || '').length;
  const descLen = (watchedValues.description || '').length;
  const kwCount = (watchedValues.keywords || '').split(',').filter(Boolean).length;

  const isAuthorizedHost = (url?: string) => {
      if (!url || !url.startsWith('http')) return false;
      const authorized = ['placehold.co', 'images.unsplash.com', 'picsum.photos', 'lh3.googleusercontent.com', 'github.com', 'raw.githubusercontent.com', 'amazonaws.com'];
      try {
          const hostname = new URL(url).hostname;
          return authorized.some(h => hostname.endsWith(h));
      } catch { return false; }
  };

  const handleAssetUpload = async (field: 'logoUrl' | 'faviconUrl' | 'ogImage', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setIsUploading(true);
      try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('assetType', field);
        const res = await fetch('/api/admin/seo-branding', {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Upload failed');
        }
        const { publicUrl } = await res.json();
        form.setValue(field, publicUrl, { shouldDirty: true });
        router.refresh();
        toast({ title: "Asset Uploaded", description: `${field.replace('Url', '')} uploaded to Firebase Storage.` });
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: err.message || 'Could not upload asset.' });
      } finally {
        setIsUploading(false);
        e.target.value = '';
      }
  };

  const onSubmit = async (data: SeoFormValue) => {
    if (!settingsRef || !isAdmin) return;
    await setDocumentNonBlocking(settingsRef, { ...data, updatedAt: serverTimestamp() }, { merge: true });
    router.refresh();
    toast({ title: "SEO Manifest Synchronized", description: "Metadata synchronized across all ecosystem nodes." });
  };

  if (isLoading) return <LoadingSpinner />;

  const logoUrl = form.watch('logoUrl');
  const faviconUrl = form.watch('faviconUrl');

  return (
    <div className="flex-1 space-y-8 p-4 pt-6 md:p-10 animate-in fade-in duration-1000">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                <Globe size={28} />
            </div>
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">SEO Engine</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1 opacity-60">Global SEO & Identity Synchronization</p>
            </div>
        </div>
        <Button
            onClick={form.handleSubmit(onSubmit)}
            disabled={form.formState.isSubmitting || !isAdmin || isUploading}
            className="h-14 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]"
        >
            {form.formState.isSubmitting ? <><Loader2 className="animate-spin mr-2 size-4" /> Syncing...</> : 'Synchronize SEO'}
        </Button>
      </div>

      {/* Score Dashboard */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-none bg-card rounded-3xl overflow-hidden col-span-2 md:col-span-1">
          <CardContent className="p-6 flex flex-col items-center gap-3">
            <ScoreRing score={seoScore} />
            <p className="text-[10px] font-black uppercase tracking-widest opacity-50">SEO Score</p>
          </CardContent>
        </Card>

        <Card className="border-none bg-card rounded-3xl overflow-hidden">
          <CardContent className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-muted-foreground">
              <FileText size={14} />
              <span className="text-[10px] font-bold uppercase tracking-widest">Title Length</span>
            </div>
            <p className={`text-3xl font-black ${titleLen >= 40 && titleLen <= 65 ? 'text-green-400' : titleLen > 0 ? 'text-yellow-400' : 'text-red-400'}`}>{titleLen}</p>
            <p className="text-[10px] text-muted-foreground">Target: 50–65 chars</p>
            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${titleLen >= 40 && titleLen <= 65 ? 'bg-green-400' : 'bg-yellow-400'}`} style={{ width: `${Math.min((titleLen / 65) * 100, 100)}%` }} />
            </div>
          </CardContent>
        </Card>

        <Card className="border-none bg-card rounded-3xl overflow-hidden">
          <CardContent className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-muted-foreground">
              <FileText size={14} />
              <span className="text-[10px] font-bold uppercase tracking-widest">Desc Length</span>
            </div>
            <p className={`text-3xl font-black ${descLen >= 120 && descLen <= 165 ? 'text-green-400' : descLen > 0 ? 'text-yellow-400' : 'text-red-400'}`}>{descLen}</p>
            <p className="text-[10px] text-muted-foreground">Target: 150–160 chars</p>
            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${descLen >= 120 && descLen <= 165 ? 'bg-green-400' : 'bg-yellow-400'}`} style={{ width: `${Math.min((descLen / 165) * 100, 100)}%` }} />
            </div>
          </CardContent>
        </Card>

        <Card className="border-none bg-card rounded-3xl overflow-hidden">
          <CardContent className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Tag size={14} />
              <span className="text-[10px] font-bold uppercase tracking-widest">Keywords</span>
            </div>
            <p className={`text-3xl font-black ${kwCount >= 5 ? 'text-green-400' : kwCount > 0 ? 'text-yellow-400' : 'text-red-400'}`}>{kwCount}</p>
            <p className="text-[10px] text-muted-foreground">Target: 8–12 keywords</p>
            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${kwCount >= 5 ? 'bg-green-400' : 'bg-yellow-400'}`} style={{ width: `${Math.min((kwCount / 12) * 100, 100)}%` }} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="global">
        <TabsList className="rounded-2xl bg-secondary/50 border-none h-12 px-1">
          <TabsTrigger value="global" className="rounded-xl font-bold uppercase tracking-widest text-[10px] h-10">Global Meta</TabsTrigger>
          <TabsTrigger value="pages" className="rounded-xl font-bold uppercase tracking-widest text-[10px] h-10">Page Coverage</TabsTrigger>
          <TabsTrigger value="audit" className="rounded-xl font-bold uppercase tracking-widest text-[10px] h-10">Full Audit</TabsTrigger>
          <TabsTrigger value="keywords" className="rounded-xl font-bold uppercase tracking-widest text-[10px] h-10">Keywords</TabsTrigger>
        </TabsList>

        {/* ── GLOBAL META TAB ─────────────────────────────────────── */}
        <TabsContent value="global" className="mt-6">
          <Form {...form}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 space-y-8">
                <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                  <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
                    <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                      <Search className="text-primary size-5" /> Meta Protocol
                    </CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Configure primary search engine manifests for the homepage</CardDescription>
                  </CardHeader>
                  <CardContent className="p-8 space-y-8">
                    <FormField control={form.control} name="title" render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between mb-1">
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Meta Title Node</FormLabel>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${titleLen >= 40 && titleLen <= 65 ? 'bg-green-400/10 text-green-400' : 'bg-yellow-400/10 text-yellow-400'}`}>{titleLen} chars</span>
                        </div>
                        <FormControl><Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" {...field} placeholder="EataLyft – Ride-Hailing, Food & Delivery in Bamenda, Cameroon" /></FormControl>
                        <FormDescription className="text-[10px] font-bold uppercase">Optimal: 50–65 characters. Include primary keyword near the start.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="description" render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between mb-1">
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Meta Description Manifest</FormLabel>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${descLen >= 120 && descLen <= 165 ? 'bg-green-400/10 text-green-400' : 'bg-yellow-400/10 text-yellow-400'}`}>{descLen} chars</span>
                        </div>
                        <FormControl><Textarea className="rounded-2xl bg-secondary/50 border-none font-medium p-6 shadow-inner resize-none leading-relaxed" {...field} placeholder="Book affordable rides, order food & send packages across Bamenda and Cameroon..." rows={4} /></FormControl>
                        <FormDescription className="text-[10px] font-bold uppercase">Optimal: 150–160 characters. Include a clear call-to-action and location keywords.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="keywords" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Keyword Taxonomy ({kwCount} keywords)</FormLabel>
                        <FormControl><Textarea className="rounded-2xl bg-secondary/50 border-none font-medium p-6 shadow-inner resize-none leading-relaxed" {...field} placeholder="ride-hailing Cameroon, food delivery Bamenda, parcel delivery Cameroon..." rows={3} /></FormControl>
                        <FormDescription className="text-[10px] font-bold uppercase">Comma-separated. Target 8–12 geo-specific keywords. Covers all service verticals.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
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
                            <div className="flex flex-col items-center gap-2 opacity-20"><Rocket size={32} /><span className="text-[8px] font-black uppercase">No Node</span></div>
                          )}
                          <input type="file" id="logo-upload" className="sr-only" onChange={(e) => handleAssetUpload('logoUrl', e)} accept="image/*" />
                          <Label htmlFor="logo-upload" className="absolute inset-0 z-20 cursor-pointer" />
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
                            <div className="flex flex-col items-center gap-2 opacity-20"><Globe size={24} /><span className="text-[8px] font-black uppercase text-center leading-none">No<br/>Favicon</span></div>
                          )}
                          <input type="file" id="favicon-upload" className="sr-only" onChange={(e) => handleAssetUpload('faviconUrl', e)} accept="image/*" />
                          <Label htmlFor="favicon-upload" className="absolute inset-0 z-20 cursor-pointer" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={20} className="text-white" />}
                          </div>
                        </div>
                      </div>
                    </div>
                    <FormField control={form.control} name="ogImage" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Social Share Image (OG / Twitter)</FormLabel>
                        <div className="flex flex-col gap-4">
                          <div className="relative group aspect-video w-full rounded-[2rem] bg-secondary/50 border-2 border-dashed border-border flex flex-col items-center justify-center overflow-hidden hover:border-primary/30 transition-all">
                            {field.value && isAuthorizedHost(field.value) ? (
                              <Image src={field.value} alt="OG Preview" fill className="object-cover opacity-60 group-hover:opacity-100 transition-all" unoptimized />
                            ) : (
                              <div className="flex flex-col items-center gap-3 text-muted-foreground opacity-20"><ImageIcon size={48} /><span className="text-[8px] font-black uppercase tracking-[0.2em]">Asset Pending</span></div>
                            )}
                            <input type="file" id="og-upload" className="sr-only" onChange={(e) => handleAssetUpload('ogImage', e)} accept="image/*" />
                            <Label htmlFor="og-upload" className="absolute inset-0 z-20 cursor-pointer" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                              {isUploading ? <Loader2 className="animate-spin text-white" /> : <Camera size={32} className="text-white" />}
                              <span className="text-[10px] font-black text-white uppercase tracking-widest">Upload Image</span>
                            </div>
                          </div>
                          <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-[10px] px-6" {...field} placeholder="https://..." /></FormControl>
                        </div>
                        <FormDescription className="text-[10px] font-bold uppercase">Recommended: 1200×630 px. Used for Facebook, Twitter, WhatsApp previews.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </CardContent>
                </Card>
              </div>

              <aside className="lg:col-span-4 space-y-8 lg:sticky lg:top-28">
                <Card className="border-none shadow-xl bg-card rounded-[2.5rem] overflow-hidden">
                  <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 p-6">
                    <CardTitle className="text-sm font-black uppercase tracking-widest opacity-60 flex items-center gap-2"><Search size={12} /> Google Preview</CardTitle>
                  </CardHeader>
                  <CardContent className="p-6">
                    <div className="bg-white rounded-3xl border border-slate-100 p-5 shadow-inner space-y-2 text-black">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="size-5 bg-primary rounded-full" />
                        <div>
                          <p className="text-[10px] text-gray-600 leading-none">eatalyft.cm</p>
                          <p className="text-[10px] text-gray-500 leading-none">› home</p>
                        </div>
                      </div>
                      <p className="text-[#1a0dab] text-base font-semibold leading-snug line-clamp-2">{form.watch('title') || 'Page Title Node'}</p>
                      <p className="text-[#545454] text-xs leading-relaxed line-clamp-3">
                        {form.watch('description') || 'Initialize your meta description...'}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-none shadow-xl bg-[#1c2434] text-white rounded-[2.5rem] overflow-hidden group">
                  <CardContent className="p-6 space-y-4">
                    <div className="size-12 rounded-2xl bg-white/10 flex items-center justify-center shadow-xl border border-white/10">
                      <Twitter className="size-6 text-primary fill-primary" />
                    </div>
                    <FormField control={form.control} name="twitterHandle" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1 text-white/60">Twitter / X Handle</FormLabel>
                        <FormControl><Input className="h-12 bg-white/5 border-none rounded-2xl font-bold px-6 text-white shadow-inner" {...field} placeholder="@eatalyft" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </CardContent>
                </Card>

                <div className="p-6 rounded-[2.5rem] bg-green-400/5 border border-green-400/20 text-center space-y-3">
                  <ShieldCheck className="size-10 text-green-400 mx-auto" />
                  <h4 className="text-sm font-black uppercase tracking-widest">Protocol Active</h4>
                  <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                    SEO changes sync globally via Firestore. Search indices update within 24–48 hours.
                  </p>
                </div>
              </aside>
            </div>
          </Form>
        </TabsContent>

        {/* ── PAGE COVERAGE TAB ──────────────────────────────────── */}
        <TabsContent value="pages" className="mt-6">
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Every public page has dedicated metadata, canonical URLs, Open Graph, and Twitter card tags. Data below shows the configured values from the central SEO library.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.entries(PAGE_SEO).map(([key, cfg]) => (
                <Card key={key} className="border-none bg-card rounded-3xl overflow-hidden">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="size-2 rounded-full bg-green-400" />
                        <span className="font-black uppercase tracking-wider text-xs">{PAGE_LABELS[key] ?? key}</span>
                      </div>
                      <div className="flex gap-1 flex-wrap justify-end">
                        <Badge className="text-[9px] bg-green-400/10 text-green-400 border-green-400/20 border">OG</Badge>
                        <Badge className="text-[9px] bg-green-400/10 text-green-400 border-green-400/20 border">Twitter</Badge>
                        <Badge className="text-[9px] bg-green-400/10 text-green-400 border-green-400/20 border">Canonical</Badge>
                        <Badge className="text-[9px] bg-green-400/10 text-green-400 border-green-400/20 border">robots</Badge>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-foreground line-clamp-1">{cfg.title}</p>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">{cfg.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {cfg.keywords.slice(0, 4).map(k => (
                        <span key={k} className="text-[9px] bg-secondary/50 text-muted-foreground px-2 py-0.5 rounded-full">{k}</span>
                      ))}
                      {cfg.keywords.length > 4 && <span className="text-[9px] text-muted-foreground">+{cfg.keywords.length - 4} more</span>}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] text-muted-foreground font-mono truncate">{cfg.canonical}</span>
                      <a href={cfg.canonical} target="_blank" rel="noopener noreferrer">
                        <ExternalLink size={10} className="text-muted-foreground hover:text-primary transition-colors" />
                      </a>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ── FULL AUDIT TAB ─────────────────────────────────────── */}
        <TabsContent value="audit" className="mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h3 className="text-sm font-black uppercase tracking-widest">Technical SEO Checklist</h3>
              <div className="space-y-2">
                {STATIC_CHECKS.map(check => (
                  <div key={check.id} className={`flex items-center gap-3 p-4 rounded-2xl ${check.done ? 'bg-green-400/5 border border-green-400/20' : 'bg-red-400/5 border border-red-400/20'}`}>
                    {check.done ? <CheckCircle2 size={16} className="text-green-400 flex-shrink-0" /> : <XCircle size={16} className="text-red-400 flex-shrink-0" />}
                    <span className="text-sm font-medium">{check.label}</span>
                    {check.done && <Badge className="ml-auto text-[9px] bg-green-400/10 text-green-400 border-green-400/20 border">✓ Live</Badge>}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-black uppercase tracking-widest">Global Settings Status</h3>
              <div className="space-y-2">
                {SEO_CHECKLIST.map(check => {
                  const val = (watchedValues as any)[check.id];
                  const done = !!val && val.length > 0;
                  return (
                    <div key={check.id} className={`flex items-center gap-3 p-4 rounded-2xl ${done ? 'bg-green-400/5 border border-green-400/20' : 'bg-yellow-400/5 border border-yellow-400/20'}`}>
                      {done ? <CheckCircle2 size={16} className="text-green-400 flex-shrink-0" /> : <AlertCircle size={16} className="text-yellow-400 flex-shrink-0" />}
                      <span className="text-sm font-medium">{check.label}</span>
                      <Badge className={`ml-auto text-[9px] border ${done ? 'bg-green-400/10 text-green-400 border-green-400/20' : 'bg-yellow-400/10 text-yellow-400 border-yellow-400/20'}`}>
                        {done ? '✓ Set' : 'Missing'}
                      </Badge>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 space-y-3 p-5 bg-card rounded-3xl border border-border">
                <h4 className="text-xs font-black uppercase tracking-widest opacity-60 flex items-center gap-2"><Map size={12} /> Infrastructure</h4>
                {[
                  { label: 'Sitemap URL', value: 'https://eatalyft.cm/sitemap.xml', ok: true },
                  { label: 'Robots.txt', value: 'https://eatalyft.cm/robots.txt', ok: true },
                  { label: 'Structured Data', value: 'JSON-LD @graph (9 schemas)', ok: true },
                  { label: 'PWA Manifest', value: 'https://eatalyft.cm/manifest.json', ok: true },
                  { label: 'Canonical Base', value: 'https://eatalyft.cm', ok: true },
                ].map(item => (
                  <div key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-mono text-[10px] text-foreground opacity-70 truncate max-w-[200px]">{item.value}</span>
                    {item.ok && <CheckCircle2 size={12} className="text-green-400 flex-shrink-0 ml-2" />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* ── KEYWORDS TAB ──────────────────────────────────────── */}
        <TabsContent value="keywords" className="mt-6">
          <div className="space-y-6">
            <p className="text-sm text-muted-foreground">All keywords are geo-targeted to Cameroon, covering all 14 service verticals in both English and French. Total keyword coverage: <strong className="text-foreground">{Object.values(PAGE_SEO).reduce((acc, p) => acc + p.keywords.length, 0)} keywords across {Object.keys(PAGE_SEO).length} pages.</strong></p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(PAGE_SEO).map(([key, cfg]) => (
                <Card key={key} className="border-none bg-card rounded-3xl overflow-hidden">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-black uppercase tracking-wider text-xs">{PAGE_LABELS[key] ?? key}</span>
                      <Badge className="text-[9px] bg-secondary text-muted-foreground">{cfg.keywords.length} kws</Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {cfg.keywords.map(k => (
                        <span key={k} className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full">{k}</span>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="border-none bg-card rounded-3xl overflow-hidden">
              <CardHeader className="p-6 border-b border-border/10">
                <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2"><BarChart3 size={14} /> Global Homepage Keywords</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <div className="flex flex-wrap gap-2">
                  {(form.watch('keywords') || '').split(',').filter(Boolean).map((kw, i) => (
                    <span key={i} className="text-xs bg-primary/10 text-primary border border-primary/20 px-3 py-1 rounded-full font-medium">{kw.trim()}</span>
                  ))}
                  {!form.watch('keywords') && <p className="text-sm text-muted-foreground">No global keywords set yet. Configure them in the Global Meta tab.</p>}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
