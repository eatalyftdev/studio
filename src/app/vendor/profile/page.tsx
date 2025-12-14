
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useUser, useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { doc, collection, query, orderBy, limit, deleteDoc } from 'firebase/firestore';
import { signOut, deleteUser } from 'firebase/auth';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Camera, LogOut, Verified, Mail, Phone, MapPin, LocateFixed, ChevronRight, X, Receipt, Wallet, AlertTriangle } from 'lucide-react';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import Image from 'next/image';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { EmailAuthProvider } from 'firebase/auth';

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
    createdAt?: {
        toDate: () => Date;
    };
};

type Transaction = {
    id: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit' | 'payout';
    status: 'pending' | 'completed' | 'failed';
    transactionDate: { toDate: () => Date };
    serviceType: string;
}

const profileSchema = z.object({
  name: z.string().min(1, "Restaurant name is required."),
  description: z.string().min(10, "Description is too short.").optional().or(z.literal('')),
  phoneNumber: z.string().min(1, "Phone number is required."),
  email: z.string().email("Invalid email address."),
  address: z.string().min(1, "Address is required."),
  isOpen: z.boolean(),
  slogan: z.string().optional(),
});

const passwordSchema = z.object({
  password: z.string().min(1, "Password is required."),
});

export default function VendorProfilePage() {
  const { user, isUserLoading, reauthenticate } = useUser();
  const firestore = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isReauthDialogOpen, setIsReauthDialogOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);


  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `vendors/${user.uid}`);
  }, [firestore, user]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `vendors/${user.uid}/transactions`), orderBy('transactionDate', 'desc'), limit(5));
  }, [firestore, user]);

  const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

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

  useEffect(() => {
    // Lazy migration for existing vendors without a walletBalance
    if (vendorProfile && typeof vendorProfile.walletBalance === 'undefined' && vendorRef) {
        setDocumentNonBlocking(vendorRef, { walletBalance: 0 }, { merge: true });
        toast({
            title: "Wallet Activated",
            description: "Your vendor wallet has been initialized.",
        });
    }
  }, [vendorProfile, vendorRef, toast]);


  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/vendor/login');
    }
  };

  const onSubmit = async (data: z.infer<typeof profileSchema>) => {
    if (!vendorRef) return;
    setLoading(true);

    try {
        const dataToUpdate = {
            name: data.name,
            description: data.description,
            phoneNumber: data.phoneNumber,
            address: data.address,
            isOpen: data.isOpen,
            slogan: data.slogan,
        };

        setDocumentNonBlocking(vendorRef, dataToUpdate, { merge: true });

        toast({
            title: 'Profile Saved',
            description: 'Your restaurant profile has been successfully updated.',
        });
    } catch (error: any) {
         toast({
            title: 'Error',
            description: `Could not save profile: ${error.message}`,
            variant: 'destructive',
        });
    } finally {
        setLoading(false);
    }
  };
  
   const handleDeleteAccount = async () => {
    setIsDeleting(true);

    try {
        await reauthenticate(reauthPassword);

        // Delete Firestore document
        if (vendorRef) {
            await deleteDoc(vendorRef);
        }

        // Delete Firebase Auth user
        if (user) {
            await deleteUser(user);
        }

        toast({
            title: "Account Deleted",
            description: "Your account has been permanently deleted.",
        });

        setIsReauthDialogOpen(false);
        setIsDeleteDialogOpen(false);
        router.push('/');

    } catch (error: any) {
         toast({
            variant: "destructive",
            title: "Deletion Failed",
            description: error.message === 'auth/wrong-password' ? 'Incorrect password. Please try again.' : `Could not delete your account: ${error.message}`,
        });
    } finally {
        setIsDeleting(false);
        setReauthPassword('');
    }
  };

  if (isUserLoading || isProfileLoading) {
    return <LoadingSpinner />;
  }
  
  if (!vendorProfile) {
      return (
          <div className="flex h-screen items-center justify-center">
              <p>Could not load vendor profile. You may not have the required permissions.</p>
          </div>
      )
  }

  const registrationYear = vendorProfile.createdAt ? vendorProfile.createdAt.toDate().getFullYear() : new Date().getFullYear();

  return (
    <>
    <div className="relative flex h-auto min-h-screen w-full flex-col bg-background-dark font-display overflow-x-hidden text-white">
      <header className="sticky top-0 z-40 flex items-center bg-background-dark/95 backdrop-blur-md p-4 pb-4 justify-between border-b border-white/5">
        <Button variant="ghost" size="icon" className="text-white shrink-0" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h2 className="text-white text-lg font-bold leading-tight flex-1 text-center">Profile Settings</h2>
        <Button variant="link" onClick={form.handleSubmit(onSubmit)} className="text-primary font-bold text-sm uppercase tracking-wider hover:text-white transition-colors" disabled={loading}>
          {loading ? 'Saving...' : 'Save'}
        </Button>
      </header>

      <main className="flex-1 flex flex-col gap-6 p-4 pb-24 max-w-lg mx-auto w-full">
        <section className="flex flex-col items-center justify-center mt-2">
            <div className="relative group cursor-pointer" onClick={() => toast({title: "Feature coming soon!", description: "Image uploads will be enabled in a future update."})}>
                <div className="w-24 h-24 rounded-full border-2 border-primary overflow-hidden">
                    <Image alt={vendorProfile.name} className="w-full h-full object-cover" width={96} height={96} src={vendorProfile.photoUrl || 'https://lh3.googleusercontent.com/aida-public/AB6AXuBZCSsx2GYAqXCDDw0pUZZHhLp_9gF-KZ_CQzkS76gGjTcN4_nSwbD5XoBPr9SvEu30M4K2k3MdpeG57q9RGfV--WdTR99DxZBZD8_INNex61WIEFVB5bbSqtDzU3XIJx2_V1LLHQerBCK1Vm6eAixBlqD53F4bUIaoZTzG6eUXPA73jbeIcbrv7vOfWqCOfWvk06RTHNoZx2GRUoqDz38vQWquP5KIEshb0LkyKF8J3hGB0nWP3Nl90fonrP_iTZNSv61FKdsf5g'}/>
                </div>
                <div className="absolute bottom-0 right-0 bg-primary w-8 h-8 rounded-full flex items-center justify-center border-2 border-background-dark text-white shadow-lg">
                    <Camera className="h-4 w-4"/>
                </div>
            </div>
             <div className="flex items-center gap-2 mt-3">
                <h1 className="text-white text-xl font-bold">{vendorProfile.name}</h1>
                {vendorProfile.isVerified && <VerifiedBadge />}
            </div>
            {vendorProfile.slogan && <p className="text-white/70 text-sm italic">"{vendorProfile.slogan}"</p>}
            <p className="text-white/50 text-xs mt-1">Since {registrationYear}</p>
        </section>

        <form className="space-y-6">
            <section>
                 <div className="bg-surface-dark rounded-xl border border-white/5 overflow-hidden">
                     <Link href="/vendor/wallet" className="p-4 flex items-center gap-3 border-b border-white/5 cursor-pointer hover:bg-white/5 transition-colors">
                        <Wallet className="text-white/40"/>
                        <div className="flex-1">
                            <p className="font-bold text-sm text-white">Wallet & Payouts</p>
                            <p className="text-xs text-white/60">View balance and manage payouts</p>
                        </div>
                        <ChevronRight className="text-white/40"/>
                    </Link>
                 </div>
            </section>
            
            <section className="flex flex-col gap-4">
                 <h3 className="text-[#cb9090] text-xs font-bold uppercase tracking-wider ml-1">Restaurant Details</h3>
                 <div className="bg-surface-dark rounded-xl border border-white/5 overflow-hidden">
                    <div className="p-4 border-b border-white/5">
                        <Label className="block text-xs font-medium text-white/60 mb-1">Restaurant Name</Label>
                        <Controller name="name" control={form.control} render={({ field }) => <Input className="w-full bg-transparent border-none p-0 text-white font-medium focus:ring-0 placeholder-white/20 text-sm h-auto" {...field} />} />
                        {form.formState.errors.name && <p className="text-destructive text-xs mt-1">{form.formState.errors.name.message}</p>}
                    </div>
                     <div className="p-4 border-b border-white/5">
                        <Label className="block text-xs font-medium text-white/60 mb-1">Description</Label>
                         <Controller name="description" control={form.control} render={({ field }) => <Textarea className="w-full bg-transparent border-none p-0 text-white font-medium focus:ring-0 placeholder-white/20 text-sm resize-none h-auto" rows={2} {...field} />} />
                         {form.formState.errors.description && <p className="text-destructive text-xs mt-1">{form.formState.errors.description.message}</p>}
                    </div>
                     <div className="p-4 border-b border-white/5">
                        <Label className="block text-xs font-medium text-white/60 mb-1">Slogan</Label>
                         <Controller name="slogan" control={form.control} render={({ field }) => <Input className="w-full bg-transparent border-none p-0 text-white font-medium focus:ring-0 placeholder-white/20 text-sm h-auto" {...field} />} />
                         {form.formState.errors.slogan && <p className="text-destructive text-xs mt-1">{form.formState.errors.slogan.message}</p>}
                    </div>
                    <div className="p-4">
                        <Label className="block text-xs font-medium text-white/60 mb-1">Cuisine Type</Label>
                        <div className="flex flex-wrap gap-2 mt-2">
                            <span className="px-3 py-1 rounded-full bg-surface-highlight text-white text-xs border border-white/10 flex items-center gap-1">Italian <X className="h-3 w-3 cursor-pointer"/></span>
                            <span className="px-3 py-1 rounded-full bg-surface-highlight text-white text-xs border border-white/10 flex items-center gap-1">Pizza <X className="h-3 w-3 cursor-pointer"/></span>
                            <Button type="button" variant="outline" size="sm" className="h-auto text-xs px-3 py-1 rounded-full border-primary text-primary hover:bg-primary hover:text-white transition-colors">+ Add</Button>
                        </div>
                    </div>
                 </div>
            </section>
            
            <section className="flex flex-col gap-4">
                 <h3 className="text-[#cb9090] text-xs font-bold uppercase tracking-wider ml-1">Contact & Location</h3>
                  <div className="bg-surface-dark rounded-xl border border-white/5 overflow-hidden">
                    <div className="p-4 flex items-center gap-3 border-b border-white/5">
                        <Phone className="text-white/40"/>
                        <div className="flex-1">
                            <Label className="block text-xs font-medium text-white/60">Phone Number</Label>
                            <Controller name="phoneNumber" control={form.control} render={({ field }) => <Input className="w-full bg-transparent border-none p-0 text-white font-medium focus:ring-0 placeholder-white/20 text-sm h-auto" type="tel" {...field} />} />
                            {form.formState.errors.phoneNumber && <p className="text-destructive text-xs mt-1">{form.formState.errors.phoneNumber.message}</p>}
                        </div>
                    </div>
                    <div className="p-4 flex items-center gap-3 border-b border-white/5">
                        <Mail className="text-white/40"/>
                        <div className="flex-1">
                            <Label className="block text-xs font-medium text-white/60">Email Address</Label>
                            <Controller name="email" control={form.control} render={({ field }) => <Input className="w-full bg-transparent border-none p-0 text-white font-medium focus:ring-0 placeholder-white/20 text-sm h-auto" type="email" {...field} disabled />} />
                        </div>
                    </div>
                    <div className="p-4 flex items-center gap-3">
                         <MapPin className="text-white/40"/>
                         <div className="flex-1">
                            <Label className="block text-xs font-medium text-white/60">Address</Label>
                            <Controller name="address" control={form.control} render={({ field }) => <Input className="w-full bg-transparent border-none p-0 text-white font-medium focus:ring-0 placeholder-white/20 text-sm h-auto" {...field} />} />
                             {form.formState.errors.address && <p className="text-destructive text-xs mt-1">{form.formState.errors.address.message}</p>}
                        </div>
                        <LocateFixed className="text-primary cursor-pointer text-lg"/>
                    </div>
                 </div>
            </section>
            
             <section className="flex flex-col gap-4">
                 <h3 className="text-[#cb9090] text-xs font-bold uppercase tracking-wider ml-1">Store Status</h3>
                <div className="bg-surface-dark rounded-xl border border-white/5 p-4 flex flex-col gap-4">
                     <div className="flex items-center justify-between">
                         <div>
                            <p className="text-white text-sm font-medium">Open for Orders</p>
                            <p className="text-white/40 text-xs">When off, your store won't appear in search.</p>
                         </div>
                         <Controller name="isOpen" control={form.control} render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
                    </div>
                </div>
            </section>

             <section className="flex flex-col gap-4">
                <h3 className="text-[#cb9090] text-xs font-bold uppercase tracking-wider ml-1">Recent Transactions</h3>
                <Card className="bg-surface-dark border border-white/5 p-4">
                    <CardContent className="p-0">
                        {areTransactionsLoading ? (
                            <p className="text-center text-white/50">Loading history...</p>
                        ) : transactions && transactions.length > 0 ? (
                            <div className="space-y-4">
                                {transactions.map(tx => (
                                    <div key={tx.id} className="flex justify-between items-center">
                                        <div className="flex items-center gap-3">
                                            <div className="bg-surface-highlight size-10 rounded-lg flex items-center justify-center">
                                                <Receipt className="text-white/60"/>
                                            </div>
                                            <div>
                                                <p className="font-bold text-sm capitalize">{tx.type} • {tx.serviceType}</p>
                                                <p className="text-xs text-white/40">{tx.transactionDate.toDate().toLocaleDateString()}</p>
                                            </div>
                                        </div>
                                        <p className="font-bold text-sm text-green-400">+₣{tx.amount.toFixed(2)}</p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-center text-white/50 py-4">No transactions yet.</p>
                        )}
                    </CardContent>
                </Card>
            </section>

             <section className="mt-4 flex flex-col gap-3">
                <Button onClick={handleLogout} variant="secondary" type="button" className="w-full bg-surface-dark text-white font-bold text-sm py-4 rounded-xl hover:bg-surface-highlight transition-colors flex items-center justify-center gap-2">
                    <LogOut/> Log Out
                </Button>
                <Button onClick={() => setIsDeleteDialogOpen(true)} variant="destructive" type="button" className="w-full bg-red-900/10 text-red-500 font-bold text-sm py-4 rounded-xl hover:bg-red-900/20 transition-colors">
                    Delete Account
                </Button>
            </section>
        </form>
      </main>
    </div>

    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
                This action cannot be undone. This will permanently delete your
                account and remove all your data from our servers.
            </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
                className="bg-destructive hover:bg-destructive/90"
                onClick={() => {
                    setIsDeleteDialogOpen(false);
                    setIsReauthDialogOpen(true);
                }}
            >
                Continue
            </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>

    <Dialog open={isReauthDialogOpen} onOpenChange={setIsReauthDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Re-authentication Required</DialogTitle>
                <DialogDescription>
                    For your security, please enter your password to confirm account deletion.
                </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
                <Input
                    type="password"
                    placeholder="Enter your password"
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                />
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsReauthDialogOpen(false)}>Cancel</Button>
                <Button variant="destructive" onClick={handleDeleteAccount} disabled={isDeleting}>
                    {isDeleting ? 'Deleting...' : 'Confirm & Delete'}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    </>
  );
}
