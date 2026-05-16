'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { generatePublicIdClient } from '@/lib/public-id-client';
import { useFirestore } from '@/firebase';
import { supabase } from '@/lib/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Car, Phone, Mail, Lock, ArrowRight, Hash, ShieldCheck, Activity, Globe, Camera, Loader2, UploadCloud, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Image from 'next/image';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
  vehicleModel: z.string().min(1, 'Vehicle model is required'),
  licensePlate: z.string().min(1, 'License plate is required'),
});

type DriverFormValue = z.infer<typeof formSchema>;

export default function DriverSignupPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [syncedAvatarUrl, setSyncedAvatarUrl] = useState<string | null>(null);
  const [syncedDocs, setSyncedDocs] = useState<string[]>([]);

  const form = useForm<DriverFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phoneNumber: '',
      password: '',
      vehicleModel: '',
      licensePlate: '',
    },
  });

  const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'drivers');
      if (result) {
          setSyncedAvatarUrl(result.publicUrl);
          toast({ title: "Visual Node Synced" });
      }
  };

  const handleDocSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'drivers');
      if (result) {
          setSyncedDocs(prev => [...prev, result.publicUrl]);
          toast({ title: "Credential Logged" });
      }
  };

  const onSubmit = async (data: DriverFormValue) => {
    setLoading(true);
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Network Error', description: 'Gateway connection failed.' });
      setLoading(false);
      return;
    }

    try {
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: { data: { display_name: data.fullName, phone: data.phoneNumber, role: 'driver' } },
      });
      if (signUpError) throw signUpError;
      const userId = authData.user!.id;

      const [firstName, ...lastNameParts] = data.fullName.split(' ');
      const lastName = lastNameParts.join(' ');

      await supabase.from('profiles').upsert({
        id: userId, display_name: data.fullName, phone: data.phoneNumber,
        photo_url: syncedAvatarUrl, role: 'driver', status: 'pending',
      });

      const [userPub, walletPub, driverPub] = await Promise.all([
          generatePublicIdClient(firestore, 'user'),
          generatePublicIdClient(firestore, 'wallet'),
          generatePublicIdClient(firestore, 'driver'),
      ]);

      const batch = writeBatch(firestore);
      
      const userRef = doc(firestore, 'users', userId);
      batch.set(userRef, {
          uid: userId,
          publicId: userPub,
          role: "driver",
          active: true,
          status: 'pending',
          firstName,
          lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          photoURL: syncedAvatarUrl,
          wallet: { balance: 0, currency: 'XAF' },
          createdAt: serverTimestamp(),
      });
      
      const walletRef = doc(firestore, 'wallets', userId);
      batch.set(walletRef, {
          uid: userId,
          publicId: walletPub,
          role: "driver",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      const driverRef = doc(firestore, 'drivers', userId);
      batch.set(driverRef, {
        id: userId,
        publicId: driverPub,
        firstName,
        lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        photoUrl: syncedAvatarUrl,
        documents: syncedDocs,
        vehicleDetails: {
            type: 'car',
            model: data.vehicleModel,
            licensePlate: data.licensePlate,
        },
        accountStatus: 'pending_approval',
        isOnline: true,
        availability: 'available',
        rating: 5.0,
        totalTrips: 0,
        isVerified: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Application Transmitted', description: "Pilot profile created. Verification protocol initiated." });
      router.push('/driver/dashboard');

    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-8">
        <section className="flex flex-col items-center py-8 bg-secondary/30 rounded-[2.5rem] border border-border/50 shadow-inner relative group">
            <div className="size-28 rounded-[2rem] overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background flex items-center justify-center">
                {syncedAvatarUrl ? (
                    <Image src={syncedAvatarUrl} alt="Avatar" fill className="object-cover" unoptimized={syncedAvatarUrl.startsWith('blob:')} />
                ) : (
                    <User size={32} className="text-muted-foreground opacity-20" />
                )}
                {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
            </div>
            <input type="file" id="pilot-avatar-sync" className="sr-only" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
            <Label htmlFor="pilot-avatar-sync" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC PORTRAIT'}
            </Label>
        </section>

        <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
                <User size={14} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Identity Manifest</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="fullName"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Legal Full Name" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="phoneNumber"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Mobile Proxy (+237...)" type="tel" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
            </div>
        </section>

        <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                    <FileText size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Credentials Hub</h3>
                </div>
                <Badge variant="outline" className="text-[8px] font-black">{syncedDocs.length} NODES</Badge>
            </div>
            <div className="grid grid-cols-3 gap-3">
                {syncedDocs.map((url, i) => (
                    <div key={i} className="aspect-square rounded-2xl relative overflow-hidden border border-border">
                        <Image src={url} alt="" fill className="object-cover" unoptimized={url.startsWith('blob:')} />
                    </div>
                ))}
                <label className="aspect-square rounded-2xl border-2 border-dashed border-border/50 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-secondary transition-all">
                    <input type="file" className="sr-only" onChange={handleDocSync} accept="image/*" disabled={isUploading} />
                    <UploadCloud size={20} className="text-muted-foreground" />
                    <span className="text-[7px] font-black uppercase">Add Proof</span>
                </label>
            </div>
        </section>

        <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
                <Car size={14} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Asset Intelligence</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="vehicleModel"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Vehicle Model (e.g. Toyota Yaris)" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="licensePlate"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-black uppercase tracking-[0.2em] shadow-inner" placeholder="Plate ID (ABC-123)" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
            </div>
        </section>

        <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
                <ShieldCheck size={14} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Secure Credentials</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Input className="h-14 lg:h-16 px-6 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Pilot Email Address" type="email" {...field} />
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <div className="relative">
                                    <Input className="h-14 lg:h-16 px-6 pr-12 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" placeholder="Create Access Key" type={showPassword ? 'text' : 'password'} {...field} />
                                    <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                                        <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                                    </button>
                                </div>
                            </FormControl>
                            <FormMessage className="text-[9px] font-bold uppercase ml-2" />
                        </FormItem>
                    )}
                />
            </div>
        </section>

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                        <Globe size={18} />
                    </div>
                    <span className="text-xs font-black uppercase tracking-widest text-foreground">Protocol Audit</span>
                </div>
                <Badge variant="outline" className="border-primary/20 text-primary text-[8px] font-black h-5 px-2 uppercase">Required</Badge>
            </div>
            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest">
                By initializing this node, you agree to undergo a high-fidelity biometric and background audit as per the Eatalyft Security Core mandate.
            </p>
        </div>

        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-3xl shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all flex items-center justify-between px-10 group relative overflow-hidden" disabled={loading || isUploading}>
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <div className="flex items-center gap-4 relative z-10">
                {loading ? <Loader2 className="animate-spin size-6" /> : <Activity className="size-6" />}
                <span className="tracking-[0.2em]">{loading ? 'SYNCHRONIZING...' : 'INITIALIZE PILOT NODE'}</span>
             </div>
             <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                <ArrowRight size={24}/>
             </div>
        </Button>
    </div>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      title="Pilot Deployment"
      subtitle="Join the next generation of precision mobility."
      heroTitle="LYFT PILOT"
      heroSubtitle="Integrated Fleet Cluster"
      loginUrl="/driver/login"
      signupUrl="/driver/signup"
    />
  );
}
