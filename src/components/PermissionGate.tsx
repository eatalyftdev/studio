'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MapPin, Bell } from 'lucide-react';
import { hasRequestedPermissions, setPermissionsRequested } from '@/lib/permissions-store';
import { useFCM } from '@/hooks/use-fcm';

const PERMISSION_EXEMPT_PATHS = [
  '/status',
  '/launch',
  '/admin',
  '/driver',
  '/agent',
  '/vendor',
  '/ledger',
  '/dispatch',
  '/agency',
  '/hotel',
  '/influencer',
  '/signup',
  '/login',
  '/forgot-password',
  '/verify-email',
];

export default function PermissionGate({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const pathname = usePathname();
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  
  // Initialize the FCM hook. It will attempt registration once permissions are granted.
  const { fcmToken, error: fcmError } = useFCM();

  useEffect(() => {
    // Skip permission dialog on exempt paths (status page, launch page, etc.)
    if (PERMISSION_EXEMPT_PATHS.some((p) => pathname === p || pathname?.startsWith(p + '/'))) return;
    // Only show the dialog if permissions have never been requested before in this browser/WebView
    if (!hasRequestedPermissions()) {
      setShowPermissionDialog(true);
    }
  }, [pathname]);

  const requestAllPermissions = async () => {
    setShowPermissionDialog(false);
    setPermissionsRequested();

    // 1. Location
    try {
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {
             toast({
              title: 'Location Enabled',
              description: 'We can now find the best services near you.',
            });
          }, 
          () => { 
            toast({
              variant: 'destructive',
              title: 'Location Access Denied',
              description: 'You can still use the app, but manual address entry will be required.',
            });
          }
        );
      }
    } catch (error) {
      console.error('Error requesting location:', error);
    }
    
    // 2. Notifications
    try {
      if ('Notification' in window) {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
           toast({
              title: 'Notifications Active',
              description: 'You will receive real-time updates on your trips and orders.',
            });
           // Token retrieval in useFCM will trigger automatically on the next render
        }
      }
    } catch (error) {
        console.error('Error requesting notifications:', error);
    }
  };

  return (
    <>
      <AlertDialog open={showPermissionDialog} onOpenChange={setShowPermissionDialog}>
        <AlertDialogContent className="bg-background-dark border-card-border max-w-[90vw] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white text-2xl font-bold tracking-tight">Unlock Full Experience</AlertDialogTitle>
            <AlertDialogDescription className="text-[#cb9090] font-medium">
             Eatalyft works best when we can communicate with you and know your location.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex items-start gap-4 bg-surface-dark p-4 rounded-xl border border-white/5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <MapPin className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h4 className="font-bold text-white text-sm">Real-time Logistics</h4>
                <p className="text-xs text-white/50 leading-relaxed">Required for ride-matching and accurate delivery tracking.</p>
              </div>
            </div>
            <div className="flex items-start gap-4 bg-surface-dark p-4 rounded-xl border border-white/5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bell className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h4 className="font-bold text-white text-sm">Instant Alerts</h4>
                <p className="text-xs text-white/50 leading-relaxed">Get pings when your driver arrives or your food is ready.</p>
              </div>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogAction onClick={requestAllPermissions} className="w-full h-12 bg-primary hover:bg-red-600 font-bold uppercase tracking-widest text-sm shadow-lg shadow-primary/20">
              Enable Smart Services
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {children}
    </>
  );
}
