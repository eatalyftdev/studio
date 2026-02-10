'use client';

import React from 'react';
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
import { Globe, Search, Image as ImageIcon, Twitter } from 'lucide-react';

const seoSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().min(10, 'Description is too short'),
  keywords: z.string().min(1, 'Keywords are required'),
  ogImage: z.string().url('Invalid OG Image URL').optional().or(z.literal('')),
  twitterHandle: z.string().optional().or(z.literal('')),
});

type SeoFormValue = z.infer<typeof seoSchema>;

export default function SeoSettingsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  const firestore = useFirestore();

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
        ogImage: seoSettings?.ogImage || '/favicon.png',
        twitterHandle: seoSettings?.twitterHandle || '@eatalyft',
    },
  });

  const onSubmit = async (data: SeoFormValue) => {
    if (!settingsRef || !isAdmin) return;

    setDocumentNonBlocking(settingsRef, {
        ...data,
        updatedAt: serverTimestamp(),
    }, { merge: true });

    toast({ 
        title: "SEO Settings Saved", 
        description: "Your global metadata has been updated and will be reflected shortly." 
    });
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold tracking-tight">SEO & Metadata</h2>
        <Button 
            onClick={form.handleSubmit(onSubmit)} 
            disabled={form.formState.isSubmitting || !isAdmin}
            className="shadow-lg shadow-primary/20"
        >
            {form.formState.isSubmitting ? 'Saving...' : 'Save Settings'}
        </Button>
      </div>
      
      <Form {...form}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                Global Meta Tags
              </CardTitle>
              <CardDescription>Configure primary SEO tags for the homepage and default values.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Meta Title</FormLabel>
                    <FormControl><Input {...field} placeholder="Eatalyft Horizon | One App, Infinite Moves" /></FormControl>
                    <FormDescription>Optimal length: 50-60 characters.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Meta Description</FormLabel>
                    <FormControl><Textarea {...field} placeholder="Describe your service..." rows={4} /></FormControl>
                    <FormDescription>Optimal length: 150-160 characters.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="keywords"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Keywords</FormLabel>
                    <FormControl><Input {...field} placeholder="e.g. logistics, delivery, ride-hailing" /></FormControl>
                    <FormDescription>Comma-separated list of keywords.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="h-5 w-5 text-primary" />
                Social Media & Open Graph
              </CardTitle>
              <CardDescription>Control how your app looks when shared on Facebook, Twitter, and LinkedIn.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <FormField
                control={form.control}
                name="ogImage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2">
                        <ImageIcon className="h-4 w-4" />
                        OG Image URL
                    </FormLabel>
                    <FormControl><Input {...field} placeholder="https://eatalyft.cm/og-image.png" /></FormControl>
                    <FormDescription>Recommended size: 1200x630 pixels.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="twitterHandle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2">
                        <Twitter className="h-4 w-4" />
                        Twitter Handle
                    </FormLabel>
                    <FormControl><Input {...field} placeholder="@eatalyft" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="rounded-lg border bg-muted/50 p-4 mt-4">
                <h4 className="text-sm font-bold mb-2 uppercase tracking-wider text-muted-foreground">Search Preview</h4>
                <div className="bg-white rounded border p-3 shadow-sm text-black">
                    <p className="text-[#1a0dab] text-lg font-medium leading-tight truncate">{form.watch('title') || 'Page Title'}</p>
                    <p className="text-[#006621] text-sm truncate">https://eatalyft.cm › ...</p>
                    <p className="text-[#545454] text-xs leading-normal mt-1 line-clamp-2">{form.watch('description') || 'Page description will appear here in search engine results.'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </Form>
    </div>
  );
}
