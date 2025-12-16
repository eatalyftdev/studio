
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAdmin } from '@/hooks/use-admin';
import Link from 'next/link';

export default function AdminProfilePage() {
  const { user } = useAdmin();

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
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 font-display bg-background-dark text-white">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="md:hidden">
                 <ArrowLeft />
            </Button>
            <h2 className="text-3xl font-bold tracking-tight">Admin Profile</h2>
        </div>
        <Button variant="outline">Edit Profile</Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Profile Card */}
        <div className="lg:col-span-1">
          <Card className="bg-surface-dark border-white/5">
            <CardContent className="flex flex-col items-center p-6 gap-5">
              <div className="relative group cursor-pointer">
                <Avatar className="h-32 w-32 ring-4 ring-primary/20 shadow-xl">
                  <AvatarImage
                    src={user?.photoURL || 'https://lh3.googleusercontent.com/aida-public/AB6AXuCCpXkQq8ozW_Vtkz0iu1bEy4PMdCwm5EmhIN1qmhgZB1Mz1B7SLliMPNvoCvLO2wNGWOnFhoZwVPLj9rBpyvARVu8TXRpWHlT_u19MxyPHrBD6GRWqVJS07SZ1JrcqCWpKwzONgcguhphVk1I0bCNnBr239EoSBAjOVmT7nXD_aFIE_M8W7VTYd4tRC6Hny6SYGQoUMYiGJSfcIIBzJZ2EAQFKDUcerTqcyZUK-oezDqWjDvjFC5xXKYo-SljloYji2pRa8sbOQQ'}
                    alt={user?.displayName || 'Admin'}
                  />
                  <AvatarFallback>{getInitials(user?.displayName)}</AvatarFallback>
                </Avatar>
                <div className="absolute bottom-1 right-1 bg-primary text-white rounded-full p-1.5 shadow-lg border-2 border-background-dark">
                  <Pencil className="h-4 w-4" />
                </div>
              </div>
              <div className="flex flex-col items-center justify-center gap-1">
                <h1 className="text-white text-2xl font-bold text-center">
                  {user?.displayName || 'Alex Admin'}
                </h1>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-primary/20 text-primary text-xs font-bold uppercase tracking-wider border border-primary/20">
                    Fleet Manager
                  </span>
                  <span className="text-gray-400 text-sm font-medium">
                    ID: EAT-9921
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

        {/* Right Column: Settings */}
        <div className="lg:col-span-2 space-y-6">
          {/* Personal Information */}
          <Card className="bg-surface-dark border-white/5">
            <CardHeader>
              <CardTitle className="text-sm font-bold uppercase tracking-wider opacity-70">
                Personal Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <Label className="text-gray-300 text-sm font-medium pl-1">
                  Email Address
                </Label>
                <div className="flex w-full items-center rounded-xl bg-surface-input border-transparent focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all overflow-hidden h-12">
                  <Mail className="text-gray-400 pl-4 h-5 w-5" />
                  <Input
                    className="w-full bg-transparent border-none text-white placeholder-gray-400 focus:ring-0 text-base py-2 pl-3 pr-4"
                    readOnly
                    type="email"
                    value={user?.email || 'alex.admin@eatalyft.com'}
                  />
                  <BadgeCheck className="text-green-500 pr-4 h-5 w-5" />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-gray-300 text-sm font-medium pl-1">
                  Phone Number
                </Label>
                <div className="flex w-full items-center rounded-xl bg-surface-input border-transparent focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all overflow-hidden h-12">
                  <Phone className="text-gray-400 pl-4 h-5 w-5" />
                  <Input
                    className="w-full bg-transparent border-none text-white placeholder-gray-400 focus:ring-0 text-base py-2 pl-3 pr-4"
                    type="tel"
                    defaultValue="+1 (555) 000-9921"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-gray-300 text-sm font-medium pl-1">
                  Department
                </Label>
                <div className="relative flex w-full items-center rounded-xl bg-surface-input border-transparent overflow-hidden h-12">
                  <Building className="text-gray-400 pl-4 h-5 w-5" />
                  <Select defaultValue="ops">
                    <SelectTrigger className="w-full bg-transparent border-none text-white focus:ring-0 text-base py-2 pl-3 pr-10 appearance-none h-full">
                       <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="ops">Regional Operations</SelectItem>
                        <SelectItem value="fleet">Fleet Management</SelectItem>
                        <SelectItem value="security">Security & Compliance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Security & Preferences */}
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="bg-surface-dark border-white/5">
              <CardHeader>
                <CardTitle className="text-sm font-bold uppercase tracking-wider opacity-70">
                  Security Center
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-white/5">
                 <Link href="#" className="flex items-center justify-between py-3 hover:bg-white/5 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-blue-500/10 text-blue-500">
                           <Lock className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">Change Password</span>
                    </div>
                     <ChevronRight className="text-gray-400 h-5 w-5" />
                </Link>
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
                    <Switch />
                </div>
              </CardContent>
            </Card>
            <Card className="bg-surface-dark border-white/5">
              <CardHeader>
                <CardTitle className="text-sm font-bold uppercase tracking-wider opacity-70">
                  Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-white/5">
                <div className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-orange-500/10 text-orange-500">
                           <Bell className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">Push Notifications</span>
                    </div>
                    <Switch defaultChecked />
                </div>
                 <div className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-teal-500/10 text-teal-500">
                           <MailWarning className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">Email Alerts</span>
                    </div>
                    <Switch />
                </div>
                 <Link href="#" className="flex items-center justify-between py-3 hover:bg-white/5 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-500/10 text-gray-300">
                            <History className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-base">View Access Logs</span>
                    </div>
                    <ChevronRight className="text-gray-400 h-5 w-5" />
                </Link>
              </CardContent>
            </Card>
          </div>
          {/* Footer Actions */}
            <div className="flex items-center justify-end gap-4 pt-4">
                <Button variant="destructive" className="bg-red-900/20 text-red-500 hover:bg-red-900/30">
                    Delete Account
                </Button>
                <Button variant="outline" className="border-primary text-primary hover:bg-primary hover:text-white">
                    <LogOut className="mr-2" />
                    Sign Out
                </Button>
            </div>
        </div>
      </div>
    </div>
  );
}

    