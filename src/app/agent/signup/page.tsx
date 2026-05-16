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
import { User, Truck, Phone, Mail, Lock, ArrowRight, MapPin, Camera, Loader2, UploadCloud, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  city: z.string().min(2, 'City is required'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
  vehicleType: z.string().min(1, 'Vehicle type is required'),
});

type AgentFormValue = z.infer<typeof formSchema>;

export default function AgentSignupPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { uploadFile, isUploading } = useS3Upload();
  
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [syncedAvatarUrl, setSyncedAvatarUrl] = useState<string | null>(null);
  const [syncedDocs, setSyncedDocs] = useState<string[]>([]);

  const form = useForm<AgentFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phoneNumber: '',
      city: '',
      password: '',
      vehicleType: 'bike',
    },
  });

  const handleAvatarSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'agents');
      if (result) {
          setSyncedAvatarUrl(result.publicUrl);
          toast({ title: "Avatar Node Synced" });
      }
  };

  const handleDocSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await uploadFile(file, 'agents');
      if (result) {
          setSyncedDocs(prev => [...prev, result.publicUrl]);
          toast({ title: "Credential Synchronized" });
      }
  };

  const onSubmit = async (data: AgentFormValue) => {
    setLoading(true);
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Auth not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: { data: { display_name: data.fullName, phone: data.phoneNumber, role: 'agent' } },
      });
      if (signUpError) throw signUpError;
      const userId = authData.user!.id;

      const [firstName, ...lastNameParts] = data.fullName.split(' ');
      const lastName = lastNameParts.join(' ');

      await supabase.from('profiles').upsert({
        id: userId, display_name: data.fullName, phone: data.phoneNumber,
        photo_url: syncedAvatarUrl, role: 'agent', status: 'pending',
      });

      const [userPub, walletPub, agentPub] = await Promise.all([
          generatePublicIdClient(firestore, 'user'),
          generatePublicIdClient(firestore, 'wallet'),
          generatePublicIdClient(firestore, 'agent'),
      ]);

      const batch = writeBatch(firestore);
      
      // 1. Central User Identity
      const userRef = doc(firestore, 'users', userId);
      batch.set(userRef, {
          uid: userId,
          publicId: userPub,
          role: "agent",
          active: true,
          status: 'pending',
          firstName,
          lastName,
          email: data.email,
          photoURL: syncedAvatarUrl,
          phoneNumber: data.phoneNumber,
          wallet: { balance: 0, currency: 'XAF' },
          createdAt: serverTimestamp(),
      });
      
      // 2. Agent Settlement Wallet
      const walletRef = doc(firestore, 'wallets', userId);
      batch.set(walletRef, {
          uid: userId,
          publicId: walletPub,
          role: "agent",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      // 3. Logistics Agent Profile
      const agentRef = doc(firestore, 'agents', userId);
      batch.set(agentRef, {
        id: userId,
        publicId: agentPub,
        firstName,
        lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        address: data.city,
        photoUrl: syncedAvatarUrl,
        documents: syncedDocs,
        vehicleDetails: {
            type: data.vehicleType,
            model: "Fleet Standard",
            licensePlate: "TBD",
        },
        accountStatus: 'pending_approval',
        isOnline: false,
        availability: 'offline',
        rating: 0,
        totalTrips: 0,
        isVerified: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Deployment Pending', description: "Your logistics profile is being reviewed by the hub." });
      router.push('/agent/dashboard');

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
            <input type="file" id="agent-avatar-sync" className="sr-only" onChange={handleAvatarSync} accept="image/*" disabled={isUploading} />
            <Label htmlFor="agent-avatar-sync" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC PORTRAIT'}
            </Label>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Legal Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="John Doe" {...field} />
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile Contact</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="+237..." type="tel" {...field} />
                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                    <FileText size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Credentials manifest</h3>
                </div>
                <Badge variant="outline" className="text-[8px] font-black">{syncedDocs.length} NODES</Badge>
            </div>
            <div className="grid grid-cols-3 gap-3">
                {syncedDocs.map((url, i) => (
                    <div key={i} className="aspect-square rounded-2xl relative overflow-hidden border border-border shadow-sm">
                        <Image src={url} alt="" fill className="object-cover" unoptimized={url.startsWith('blob:')} />
                    </div>
                ))}
                <label className="aspect-square rounded-2xl border-2 border-dashed border-border/50 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-secondary transition-all group">
                    <input type="file" className="sr-only" onChange={handleDocSync} accept="image/*" disabled={isUploading} />
                    <UploadCloud size={20} className="text-muted-foreground group-hover:text-primary transition-colors" />
                    <span className="text-[7px] font-black uppercase">Add Doc</span>
                </label>
            </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Primary Hub</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="e.g. Douala" {...field} />
                                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="vehicleType"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Mode</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="Bike, Van, etc." {...field} />
                                <Truck className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Corporate Email</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="agent@eatalyft.cm" type="email" {...field} />
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />

        <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Secure Key</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 pr-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                                <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                            </button>
                        </div>
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />

        <Button type="submit" disabled={loading || isUploading} className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-3 mt-4 relative overflow-hidden group">
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <span className="relative z-10 tracking-[0.2em]">{loading ? 'SYNCHRONIZING...' : 'JOIN THE FLEET'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5 relative z-10"/>
        </Button>
    </div>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      title="Fleet Deployment"
      subtitle="Start earning with the E-send logistics grid."
      heroTitle="FLEET AGENT"
      heroSubtitle="Logistics Precision Hub"
      loginUrl="/agent/login" signupUrl="/agent/signup"
    />
  );
}


