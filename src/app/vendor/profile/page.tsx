'use client';

/**
 * @fileOverview Redefined Vendor Professional Terminal.
 * Featuring the EataSync S3 media protocol for high-fidelity profile management.
 */

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { doc, collection, deleteDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { deleteUser, updateProfile } from 'firebase/auth';
import { performLogout } from '@/lib/logout';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Camera, LogOut, Mail, Phone, MapPin, ChevronRight, X, Wallet, AlertTriangle, ShieldCheck, Activity, Loader2 } from 'lucide-react';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { PWAInstallButton } from '@/components/pwa-install-button';
import PWAInstallCard from '@/components/PWAInstallCard';

type VendorProfile = {
    id: string;
    name: string;
    description: string;
    cuisine: string[];
    phoneNumber: string;
    email: string;
    address: string;
    isVerified: boolean;
    photoUrl?: string;
    isOpen: boolean;
    slogan?: string;
    walletBalance?: number;
    createdAt?: any;
};

const profileSchema = z.object({
  name: z.string().min(1, "Restaurant name is required."),
  description: z.string().min(10, "Description is too short.").optional().or(z.literal('')),
  phoneNumber: z.string().min(1, "Phone number is required."),
  email: z.string().email("Invalid email address."),
  address: z.string().min(1, "Address is required."),
  isOpen: z.boolean(),
  slogan: z.string().optional(),
});

export default function VendorProfilePage() {
  const { user, isUserLoading, reauthenticate } = useUser();
  const firestore = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  
  const [loading, setLoading] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isReauthDialogOpen, setIsReauthDialogOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `vendors/${user.uid}`);
  }, [firestore, user]);

  const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);

  const form = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    values: {
      name: vendorProfile?.name || '',
      description: vendorProfile?.description || '',
      phoneNumber: vendorProfile?.phoneNumber || '',
      email: vendorProfile?.email || user?.email || '',
      address: vendorProfile?.address || '',
      isOpen: vendorProfile?.isOpen ?? true,
      slogan: vendorProfile?.slogan || '',
    },
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !vendorRef || !user) return;

      const result = await uploadFile(file, 'vendors');
      if (result) {
          await updateDoc(vendorRef, {
              photoUrl: result.publicUrl,
              updatedAt: serverTimestamp()
          });
          const userRef = doc(firestore!, 'users', user.uid);
          await updateDoc(userRef, { photoURL: result.publicUrl });
          await updateProfile(user, { photoURL: result.publicUrl });
          toast({ title: "Hero Image Synchronized", description: "Business visual manifest updated." });
      }
  };

  const handleLogout = () => { if (auth) performLogout(auth, '/vendor/login'); };

  const onSubmit = async (data: z.infer<typeof profileSchema>) => {
    if (!vendorRef) return;
    setLoading(true);
    try {
        setDocumentNonBlocking(vendorRef, {
            name: data.name,
            description: data.description,
            phoneNumber: data.phoneNumber,
            address: data.address,
            isOpen: data.isOpen,
            slogan: data.slogan,
            updatedAt: new Date(),
        }, { merge: true });
        toast({ title: 'Intelligence Updated', description: 'Business profile successfully synchronized.' });
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
        setLoading(false);
    }
  };
  
  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
        await reauthenticate(reauthPassword);
        if (vendorRef) await deleteDoc(vendorRef);
        if (user) await deleteUser(user);
        toast({ title: "Identity Scrubbed", description: "All business records have been erased." });
        router.push('/');
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
        setIsDeleting(false);
        setReauthPassword('');
    }
  };

  if (isUserLoading || isProfileLoading) return <LoadingSpinner />;
  if (!vendorProfile) return <div className="p-20 text-center font-black uppercase tracking-widest opacity-20 text-foreground">Identity Node Offline</div>;

  const isUrlValid = (url?: string) => !!url && url.startsWith('http') && !url.includes('https://.s3');
  const photoUrl = (isUrlValid(vendorProfile.photoUrl) ? vendorProfile.photoUrl : undefined) || 'https://picsum.photos/seed/restaurant/400/400';

  return (
    <div className="flex min-h-screen flex-col bg-background font-display animate-in fade-in duration-700">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md px-6 py-4 flex items-center justify-between border-b border-border/50">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div>
                <h1 className="text-sm font-black uppercase tracking-[0.2em] text-foreground">Business Identity</h1>
                <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Verified Hub Partner</p>
            </div>
        </div>
        <Button variant="link" onClick={form.handleSubmit(onSubmit)} className="text-primary font-black uppercase tracking-widest text-[10px] hover:no-underline" disabled={loading}>
          {loading ? 'Syncing...' : 'Synchronize'}
        </Button>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-32">
        <div className="px-6 pt-10 pb-8 text-center relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/5 rounded-full blur-[80px] -z-10"></div>
            
            <div className="flex flex-col items-center gap-6">
                <div className="relative group">
                     <div className="size-32 rounded-[2.5rem] p-1.5 border-2 border-primary/30 border-dashed animate-[spin_20s_linear_infinite] absolute inset-0"></div>
                     <div className="size-32 rounded-[2rem] border-4 border-background shadow-2xl relative z-10 overflow-hidden bg-secondary">
                        <Image 
                            src={photoUrl} 
                            alt={vendorProfile.name} 
                            fill 
                            className="object-cover" 
                            sizes="128px"
                            unoptimized={photoUrl.startsWith('blob:') || photoUrl.startsWith('data:')}
                        />
                        <div className="absolute inset-0 bg-black/10"></div>
                     </div>
                     <input type="file" className="sr-only" id="photo-upload" onChange={handlePhotoUpload} accept="image/*" disabled={isUploading} />
                     <Label htmlFor="photo-upload" className="absolute bottom-1 right-1 bg-primary text-white rounded-xl size-9 shadow-xl border-4 border-background flex items-center justify-center z-20 hover:scale-110 transition-transform active:scale-95 cursor-pointer">
                        {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                     </Label>
                </div>
                
                <div className="space-y-2">
                    <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground leading-none">{vendorProfile.name}</h2>
                    <div className="flex items-center justify-center gap-2">
                        {vendorProfile.isVerified ? (
                           <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20">
                                <ShieldCheck className="size-3 text-primary fill-primary" />
                                <span className="text-primary font-black text-[9px] uppercase tracking-widest">Verified Partner</span>
                           </div>
                        ) : (
                            <Badge variant="secondary" className="text-[9px] font-black uppercase">Standard Tier</Badge>
                        )}
                    </div>
                </div>
            </div>
        </div>

        <div className="px-6 space-y-8">
            <section className="space-y-4">
                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1">Asset Control</h3>
                <div className="grid grid-cols-2 gap-4">
                    <Link href="/vendor/wallet" className="group flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border shadow-sm hover:shadow-md transition-all active:scale-[0.98]">
                        <div className="size-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm">
                            <Wallet className="size-5" />
                        </div>
                        <div>
                            <p className="font-black text-sm text-foreground uppercase tracking-tighter">Settlement</p>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">₣{vendorProfile.walletBalance?.toLocaleString() || '0.00'}</p>
                        </div>
                    </Link>
                    <Link href="/vendor/orders" className="group flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border shadow-sm hover:shadow-md transition-all active:scale-[0.98]">
                        <div className="size-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm">
                            <Activity className="size-5" />
                        </div>
                        <div>
                            <p className="font-black text-sm text-foreground uppercase tracking-tighter">Throughput</p>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Real-time Pulse</p>
                        </div>
                    </Link>
                </div>
            </section>

            <section className="space-y-4">
                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1">Profile Intelligence</h3>
                <div className="bg-card rounded-[2rem] p-6 border border-border/50 shadow-sm space-y-6">
                    <div className="space-y-2">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Business Slogan</Label>
                        <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold text-foreground" {...form.register('slogan')} placeholder="Taste the future..." />
                    </div>
                    <div className="space-y-2">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Contact Terminal</Label>
                        <div className="relative group">
                            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10 text-foreground" {...form.register('phoneNumber')} />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Operational Node</Label>
                        <div className="relative group">
                            <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10 text-foreground" {...form.register('address')} />
                        </div>
                    </div>
                    
                    <div className="pt-4 border-t border-border/10 flex items-center justify-between">
                        <div className="space-y-0.5">
                            <p className="text-xs font-black uppercase tracking-tighter text-foreground">Kitchen Visibility</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase">Broadcast status to ecosystem</p>
                        </div>
                        <Controller name="isOpen" control={form.control} render={({ field }) => (
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                        )} />
                    </div>
                </div>
            </section>

            <section className="space-y-4 pb-10">
                <div className="bg-primary/5 border border-primary/10 rounded-[2rem] p-6 text-center space-y-4">
                    <div className="size-12 rounded-xl bg-primary/10 mx-auto flex items-center justify-center">
                        <ShieldCheck className="size-6 text-primary" />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Protocol Guard</h4>
                        <p className="text-[9px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest">Identity and financial records protected. Node AM-04 active.</p>
                    </div>
                    <Button variant="outline" className="w-full h-14 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white" onClick={() => setIsDeleteDialogOpen(true)}>
                        <X size={14} className="mr-2" /> Execute Nuclear Wipe
                    </Button>
                </div>
                
                <PWAInstallButton
                    label="Install EataLyft App"
                    fullWidth
                    variant="outline"
                    size="default"
                    className="w-full h-14 rounded-2xl border-primary/20 bg-primary/5 text-primary font-black uppercase tracking-widest text-xs hover:bg-primary hover:text-white transition-all"
                />
                <Button onClick={handleLogout} variant="ghost" className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-xs text-muted-foreground hover:bg-secondary/50">
                    <LogOut size={16} className="mr-2" /> Terminate Session
                </Button>
            </section>

            <section className="pb-10">
              <PWAInstallCard />
            </section>
        </div>
      </main>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl p-8 bg-background">
            <AlertDialogHeader className="mb-4">
                <AlertDialogTitle className="text-2xl font-black uppercase tracking-tighter text-destructive text-center flex items-center justify-center gap-3">
                    <AlertTriangle className="size-6" /> Nuclear Deletion
                </AlertDialogTitle>
                <AlertDialogDescription className="text-center font-medium leading-relaxed mt-2 text-foreground/80">
                    This will permanently erase <strong>{vendorProfile.name}</strong> from the Eatalyft core. All menu assets, order logs, and wallet history will be scrubbed.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-col gap-2">
                <Button className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-destructive/20" onClick={() => { setIsDeleteDialogOpen(false); setIsReauthDialogOpen(true); }}>
                    Proceed to Authorization
                </Button>
                <AlertDialogCancel className="w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs bg-secondary text-foreground hover:bg-secondary/80 border-none">Abort Operation</AlertDialogCancel>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isReauthDialogOpen} onOpenChange={(open) => setIsReauthDialogOpen(open)}>
        <DialogContent className="max-w-md rounded-[2.5rem] p-8 border-none shadow-2xl bg-background">
            <DialogHeader className="mb-6">
                <DialogTitle className="text-xl font-black uppercase tracking-tighter text-foreground">Authorization Required</DialogTitle>
                <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground mt-1">Enter master key to confirm terminal deletion.</DialogDescription>
            </DialogHeader>
            <div className="space-y-6">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Master Key</Label>
                    <Input type="password" placeholder="••••••••" className="h-14 bg-secondary/50 border-none rounded-2xl font-bold text-center text-xl tracking-[0.5em] text-foreground" value={reauthPassword} onChange={(e) => setReauthPassword(e.target.value)} />
                </div>
                <Button className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 text-white font-black uppercase tracking-widest text-xs" onClick={handleDeleteAccount} disabled={!reauthPassword || isDeleting}>
                    {isDeleting ? 'Erasing Core...' : 'Execute Wipe'}
                </Button>
            </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
