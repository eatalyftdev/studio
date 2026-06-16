'use client';

import React, { useState, useEffect } from 'react';
import { User, Store, MapPin, Phone, Mail, Save, Loader2, Camera } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useFireDoc } from '@/hooks/use-fire-doc';
import { useToast } from '@/hooks/use-toast';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';

type ShopProfile = {
  id: string;
  shopName?: string;
  name?: string;
  description?: string;
  address?: string;
  city?: string;
  phoneNumber?: string;
  email?: string;
  openHours?: string;
  logoUrl?: string;
  bannerUrl?: string;
  shop_type?: string;
  shopType?: string;
  status?: string;
  isVerified?: boolean;
  rating?: number;
};

export default function ShopProfilePage() {
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  const { data: profile, isLoading, mutate } = useFireDoc<ShopProfile>('/api/shop/profile', { dataKey: 'shop' });

  const [form, setForm] = useState({
    shopName: '', description: '', address: '', city: '', phoneNumber: '', openHours: '', logoUrl: '', bannerUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (profile && !initialized) {
      setForm({
        shopName:    profile.shopName || profile.name || '',
        description: profile.description || '',
        address:     profile.address || '',
        city:        profile.city || '',
        phoneNumber: profile.phoneNumber || '',
        openHours:   profile.openHours || '',
        logoUrl:     profile.logoUrl || '',
        bannerUrl:   profile.bannerUrl || '',
      });
      setInitialized(true);
    }
  }, [profile, initialized]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, field: 'logoUrl' | 'bannerUrl') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file, field === 'logoUrl' ? 'shop-logo' : 'shop-banner');
    if (result) {
      setForm(f => ({ ...f, [field]: result.publicUrl }));
      toast({ title: field === 'logoUrl' ? 'Logo uploaded' : 'Banner uploaded' });
    }
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/shop/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Save failed');
      toast({ title: 'Profile saved', description: 'Your shop profile has been updated.' });
      mutate();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <Skeleton className="h-10 w-48 rounded-xl" />
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    );
  }

  const logoUrl = form.logoUrl || profile?.logoUrl;
  const bannerUrl = form.bannerUrl || profile?.bannerUrl;

  return (
    <form onSubmit={handleSave} className="space-y-8 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Shop Identity</p>
          <h1 className="text-2xl font-black tracking-tight">Profile</h1>
        </div>
        <Button type="submit" disabled={saving || isUploading} className="bg-primary hover:bg-red-600 text-white font-black rounded-2xl h-11 px-5 shadow-lg shadow-primary/20">
          {saving ? <Loader2 className="animate-spin size-4 mr-2" /> : <Save size={16} className="mr-2" />}
          Save Changes
        </Button>
      </div>

      {profile && (
        <div className="flex items-center gap-3">
          <Badge variant="outline" className={cn('font-black uppercase tracking-widest text-[9px]',
            profile.status === 'active' ? 'text-green-500 border-green-500/20 bg-green-500/10' :
            profile.status === 'pending_approval' ? 'text-amber-500 border-amber-500/20 bg-amber-500/10' :
            'text-destructive border-destructive/20 bg-destructive/10'
          )}>{(profile.status || 'pending').replace('_', ' ')}</Badge>
          {profile.isVerified && <Badge variant="outline" className="text-[9px] font-black text-primary border-primary/20 bg-primary/10">Verified</Badge>}
          {profile.rating && <span className="text-xs font-bold text-amber-500">⭐ {profile.rating.toFixed(1)}</span>}
        </div>
      )}

      {/* Media */}
      <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
        <CardHeader><CardTitle className="text-sm font-black uppercase tracking-widest">Shop Media</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-6">
            <div className="flex flex-col items-center gap-2">
              <div className="size-20 rounded-2xl border-2 border-primary/20 overflow-hidden bg-secondary relative">
                {logoUrl && logoUrl.startsWith('http') ? (
                  <Image src={logoUrl} alt="Logo" fill className="object-cover" unoptimized />
                ) : (
                  <div className="w-full h-full flex items-center justify-center"><Store size={24} className="text-muted-foreground" /></div>
                )}
                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="animate-spin size-5 text-white" /></div>}
              </div>
              <input type="file" id="logo-upload" className="sr-only" accept="image/*" onChange={e => handleUpload(e, 'logoUrl')} disabled={isUploading} />
              <Label htmlFor="logo-upload" className="text-[10px] font-black uppercase tracking-widest bg-primary text-white px-3 py-1.5 rounded-xl cursor-pointer flex items-center gap-1.5">
                <Camera size={11} /> Logo
              </Label>
            </div>

            <div className="flex-1">
              <div className="relative h-24 rounded-2xl border-2 border-primary/20 overflow-hidden bg-secondary">
                {bannerUrl && bannerUrl.startsWith('http') ? (
                  <Image src={bannerUrl} alt="Banner" fill className="object-cover" unoptimized />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center"><Store size={28} className="text-muted-foreground opacity-30" /></div>
                )}
              </div>
              <div className="flex justify-center mt-2">
                <input type="file" id="banner-upload" className="sr-only" accept="image/*" onChange={e => handleUpload(e, 'bannerUrl')} disabled={isUploading} />
                <Label htmlFor="banner-upload" className="text-[10px] font-black uppercase tracking-widest bg-primary text-white px-3 py-1.5 rounded-xl cursor-pointer flex items-center gap-1.5">
                  <Camera size={11} /> Upload Banner
                </Label>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Info */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader><CardTitle className="text-sm font-black uppercase tracking-widest">Shop Information</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <div>
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Shop Name</Label>
            <Input value={form.shopName} onChange={e => setForm(f => ({ ...f, shopName: e.target.value }))} className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Esse Boutique" />
          </div>
          <div>
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Description</Label>
            <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="mt-1.5 bg-secondary/50 border-none rounded-xl font-medium resize-none" rows={4} placeholder="Tell customers what makes your shop special…" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">City</Label>
              <Input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Douala" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Phone</Label>
              <Input value={form.phoneNumber} onChange={e => setForm(f => ({ ...f, phoneNumber: e.target.value }))} className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="+237 6XX XXX XXX" />
            </div>
          </div>
          <div>
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Address</Label>
            <Input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Akwa, Douala" />
          </div>
          <div>
            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Opening Hours</Label>
            <Input value={form.openHours} onChange={e => setForm(f => ({ ...f, openHours: e.target.value }))} className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Mon–Sat 8am–8pm" />
          </div>
        </CardContent>
      </Card>

      <Button type="submit" disabled={saving || isUploading} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black text-sm shadow-xl shadow-primary/20">
        {saving ? <Loader2 className="animate-spin size-5 mr-2" /> : <Save size={18} className="mr-2" />}
        Save All Changes
      </Button>
    </form>
  );
}
