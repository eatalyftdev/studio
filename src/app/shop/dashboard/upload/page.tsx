'use client';

import React, { useState } from 'react';
import { Upload, Image as ImageIcon, Camera, Loader2, CheckCircle, Copy } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { cn } from '@/lib/utils';
import Image from 'next/image';

type UploadedFile = { url: string; name: string; type: 'logo' | 'banner' | 'product' };

export default function ShopUploadPage() {
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [activeType, setActiveType] = useState<'logo' | 'banner' | 'product'>('logo');
  const [saving, setSaving] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'logo' | 'banner' | 'product') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await uploadFile(file, `shop-${type}`);
    if (result) {
      setUploadedFiles(prev => [...prev, { url: result.publicUrl, name: file.name, type }]);
      toast({ title: 'Upload successful', description: `${type} image uploaded.` });

      if (type === 'logo' || type === 'banner') {
        setSaving(true);
        try {
          const body = type === 'logo' ? { logoUrl: result.publicUrl } : { bannerUrl: result.publicUrl };
          await fetch('/api/shop/profile', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          toast({ title: 'Profile updated', description: `${type} saved to your shop profile.` });
        } catch {
          toast({ title: 'Note', description: 'Upload succeeded but could not save to profile automatically.' });
        } finally {
          setSaving(false);
        }
      }
    }
    e.target.value = '';
  };

  const UPLOAD_TYPES = [
    { type: 'logo' as const, label: 'Shop Logo', desc: 'Square image, min 400×400px', ratio: 'aspect-square', folder: 'shop-logo' },
    { type: 'banner' as const, label: 'Shop Banner', desc: 'Wide banner, min 1200×400px', ratio: 'aspect-[3/1]', folder: 'shop-banner' },
    { type: 'product' as const, label: 'Product Image', desc: 'Square product photo', ratio: 'aspect-square', folder: 'shop-products' },
  ];

  return (
    <div className="space-y-8 max-w-2xl mx-auto">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Media Manager</p>
        <h1 className="text-2xl font-black tracking-tight">Upload Media</h1>
        <p className="text-sm text-muted-foreground mt-1 font-medium">Upload and manage images for your shop, products, and profile.</p>
      </div>

      <div className="flex gap-2">
        {UPLOAD_TYPES.map(t => (
          <button key={t.type} onClick={() => setActiveType(t.type)} className={cn(
            'flex-1 h-10 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all',
            activeType === t.type ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-secondary text-muted-foreground'
          )}>{t.label}</button>
        ))}
      </div>

      {UPLOAD_TYPES.filter(t => t.type === activeType).map(t => (
        <Card key={t.type} className="border-none shadow-sm rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base font-black">{t.label}</CardTitle>
            <p className="text-xs text-muted-foreground font-medium">{t.desc}</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <input type="file" id={`upload-${t.type}`} className="sr-only" accept="image/*" onChange={e => handleUpload(e, t.type)} disabled={isUploading} />
            <label htmlFor={`upload-${t.type}`} className={cn(
              'flex flex-col items-center justify-center border-2 border-dashed rounded-3xl p-10 cursor-pointer transition-all',
              isUploading ? 'opacity-50 cursor-not-allowed border-primary/30 bg-primary/5' : 'border-border/50 hover:border-primary/40 hover:bg-primary/5'
            )}>
              {isUploading ? (
                <Loader2 size={32} className="animate-spin text-primary mb-3" />
              ) : (
                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-3">
                  <Upload size={24} className="text-primary" />
                </div>
              )}
              <p className="font-black text-sm">{isUploading ? 'Uploading…' : 'Drop image or click to upload'}</p>
              <p className="text-xs text-muted-foreground mt-1">PNG, JPG, WebP — max 10MB</p>
            </label>
          </CardContent>
        </Card>
      ))}

      {uploadedFiles.filter(f => f.type === activeType).length > 0 && (
        <div className="space-y-3">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Recent Uploads</h3>
          <div className="grid grid-cols-2 gap-3">
            {uploadedFiles.filter(f => f.type === activeType).reverse().slice(0, 4).map((f, i) => (
              <Card key={i} className="border-none shadow-sm rounded-2xl overflow-hidden">
                <div className="relative h-28 bg-gray-100">
                  <Image src={f.url} alt={f.name} fill className="object-cover" unoptimized />
                </div>
                <CardContent className="p-3">
                  <p className="text-[11px] font-bold truncate">{f.name}</p>
                  <div className="flex gap-1.5 mt-2">
                    <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(f.url); toast({ title: 'URL copied' }); }} className="flex-1 h-7 rounded-xl text-[10px] font-black">
                      <Copy size={11} className="mr-1" /> Copy URL
                    </Button>
                    <div className="h-7 w-7 rounded-xl bg-green-500/10 flex items-center justify-center">
                      <CheckCircle size={14} className="text-green-500" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
