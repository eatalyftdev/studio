
'use client';

import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  Fingerprint,
  History,
  Lock,
  Mail,
  MoreVertical,
  Phone,
  Shield,
  Pencil,
  Building,
  ChevronRight,
  LogOut,
  MailWarning,
  User as UserIcon
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { useAdmin } from '@/hooks/use-admin';
import { useDoc, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { signOut, updatePassword } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';

export default function AdminProfilePage() {
  const { user } = useAdmin();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  
  const [phone, setPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);

  const adminDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'admins', user.uid);
  }, [firestore, user]);

  const { data: adminDoc } = useDoc<{phoneNumber?: string}>(adminDocRef);

  useEffect(() => {
    if (adminDoc?.phoneNumber) {
      setPhone(adminDoc.phoneNumber);
    }
  }, [adminDoc]);

  const handleSavePhone = async () => {
    if (!adminDocRef) return;
    try {
      await setDoc(adminDocRef, { phoneNumber: phone }, { merge: true });
      toast({ title: 'Success', description: 'Phone number updated successfully.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };
  
  const handlePasswordChange = async () => {
    if (!user) {
        toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in.' });
        return;
    }
    if (newPassword.length < 6) {
         toast({ variant: 'destructive', title: 'Error', description: 'Password must be at least 6 characters.' });
        return;
    }

    try {
        await updatePassword(user, newPassword);
        toast({ title: 'Success', description: 'Password changed successfully.' });
        setNewPassword('');
        setIsPasswordDialogOpen(false);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error updating password', description: 'Please log out and log back in to change your password.' });
    }
  };
  
  const handleBiometricToggle = (enabled: boolean) => {
    if (enabled) {
      toast({
        title: 'Biometric Login Enabled (Simulated)',
        description: 'In a real app, this would prompt for device biometrics to register for future logins.',
      });
    } else {
      toast({
        title: 'Biometric Login Disabled',
      });
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/admin/login');
    }
  };

  // Helper to get initials from display name
  const getInitials = (displayName: string | null | undefined) => {
    if (!displayName) return 'A';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last =
      names.length > 1 && names[names.length - 1]
        ? names[names.length - 1].charAt(0)
        : '';
    return `${first}${last}`.toUpperCase();
  };

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 bg-background text-foreground">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold tracking-tight">Admin Profile</h2>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <Card className="bg-secondary">
            <CardContent className="flex flex-col items-center p-6 gap-5">
              <div className="relative group cursor-pointer">
                <Avatar className="h-32 w-32 ring-4 ring-primary/20 shadow-xl">
                  <AvatarImage
                    src={user?.photoURL || ''}
                    alt={user?.displayName || 'Admin'}
                  />
                  <AvatarFallback>{getInitials(user?.displayName)}</AvatarFallback>
                </Avatar>
                <div className="absolute bottom-1 right-1 bg-primary text-white rounded-full p-1.5 shadow-lg border-2 border-background">
                  <Pencil className="h-4 w-4" />
                </div>
              </div>
              <div className="flex flex-col items-center justify-center gap-1">
                <h1 className="text-2xl font-bold text-center">
                  {user?.displayName || 'Admin User'}
                </h1>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-primary/20 text-primary text-xs font-bold uppercase tracking-wider border border-primary/20">
                    Administrator
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
                  <p className="text-green-400 text-sm font-medium">
                    Active Status
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card className="bg-secondary">
            <CardHeader>
              <CardTitle className="text-sm font-bold uppercase tracking-wider opacity-70">
                Personal Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-sm font-medium pl-1">
                  Email Address
                </Label>
                <div className="flex w-full items-center rounded-xl bg-card border-border focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all overflow-hidden h-12">
                  <Mail className="text-muted-foreground pl-4 h-5 w-5" />
                  <Input
                    className="w-full bg-transparent border-none placeholder-muted-foreground focus:ring-0 text-base py-2 pl-3 pr-4"
                    readOnly
                    type="email"
                    value={user?.email || 'loading...'}
                  />
                  {user?.emailVerified && <BadgeCheck className="text-green-500 pr-4 h-5 w-5" />}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-muted-foreground text-sm font-medium pl-1">
                  Phone Number
                </Label>
                <div className="flex w-full items-center rounded-xl bg-card border-border focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all overflow-hidden h-12">
                  <Phone className="text-muted-foreground pl-4 h-5 w-5" />
                  <Input
                    className="w-full bg-transparent border-none placeholder-muted-foreground focus:ring-0 text-base py-2 pl-3 pr-4"
                    type="tel"
                    placeholder="No phone number set"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <Button variant="ghost" onClick={handleSavePhone} className="mr-2">Save</Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-6">
            <Card className="bg-secondary">
              <CardHeader>
                <CardTitle className="text-sm font-bold uppercase tracking-wider opacity-70">
                  Security Center
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-border">
                 <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
                    <DialogTrigger asChild>
                        <button className="flex items-center justify-between py-3 hover:bg-muted/50 transition-colors text-left w-full">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-blue-500/10 text-blue-500">
                                <Lock className="h-4 w-4" />
                                </div>
                                <span className="font-medium text-base">Change Password</span>
                            </div>
                            <ChevronRight className="text-muted-foreground h-5 w-5" />
                        </button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Change Password</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-2">
                             <Label htmlFor="new-password">New Password</Label>
                             <Input 
                                id="new-password"
                                type="password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Enter a new password"
                             />
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsPasswordDialogOpen(false)}>Cancel</Button>
                            <Button onClick={handlePasswordChange}>Save Password</Button>
                        </DialogFooter>
                    </DialogContent>
                 </Dialog>
                <div className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary">
                            <Shield className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">Two-Factor Auth</span>
                    </div>
                    <Switch defaultChecked />
                </div>
                <div className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-500/10 text-purple-500">
                           <Fingerprint className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">Biometric Login</span>
                    </div>
                    <Switch onCheckedChange={handleBiometricToggle} />
                </div>
              </CardContent>
            </Card>
            <Card className="bg-secondary">
              <CardHeader>
                <CardTitle className="text-sm font-bold uppercase tracking-wider opacity-70">
                  Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-border">
                <div className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-orange-500/10 text-orange-500">
                           <Bell className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">Push Notifications</span>
                    </div>
                    <Switch defaultChecked />
                </div>
                 <Link href="/admin/profile/logs" className="flex items-center justify-between py-3 hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-500/10 text-muted-foreground">
                            <History className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">View Access Logs</span>
                    </div>
                    <ChevronRight className="text-muted-foreground h-5 w-5" />
                </Link>
              </CardContent>
            </Card>
          </div>
            <div className="flex items-center justify-end gap-4 pt-4">
                <Button variant="outline" onClick={handleLogout} className="border-primary text-primary hover:bg-primary hover:text-white">
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                </Button>
            </div>
        </div>
      </div>
    </div>
  );
}
