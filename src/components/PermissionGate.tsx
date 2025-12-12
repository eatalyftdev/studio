'use client';

import { useEffect, useState }from 'react';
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
import { Camera, MapPin, Bell } from 'lucide-react';
import { hasRequestedPermissions, setPermissionsRequested } from '@/lib/permissions-store';
import { useFCM } from '@/hooks/useFCM'; // We still use this to get the token after permission is granted

export default function PermissionGate({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  
  // This hook will now just attempt to get the token if permission is already granted.
  // The request logic is handled here.
  useFCM();

  useEffect(() => {
    // Only show the dialog if permissions have never been requested before.
    if (!hasRequestedPermissions()) {
      setShowPermissionDialog(true);
    } else {
        // If already requested, we can try to re-activate non-intrusive ones silently
        // or let features request them as needed. Geolocation is a good example.
        if ('geolocation' in navigator && navigator.permissions) {
             navigator.permissions.query({ name: 'geolocation' }).then(permissionStatus => {
                if (permissionStatus.state === 'granted') {
                    // It's already granted, we can trigger a location read if needed by the app
                    navigator.geolocation.getCurrentPosition(() => {}, () => {});
                }
             });
        }
    }
  }, []);

  const requestAllPermissions = async () => {
    setShowPermissionDialog(false);
    // Mark that we've gone through the permission request flow once.
    setPermissionsRequested();

    // 1. Location
    try {
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {
             toast({
              title: 'Location Enabled',
              description: 'Location services are active.',
            });
          }, 
          () => { 
            toast({
              variant: 'destructive',
              title: 'Location Access Denied',
              description: 'Please enable location permissions in your browser settings for a better experience.',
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
              title: 'Notifications Enabled',
              description: 'You will now receive updates.',
            });
            // The useFCM hook will pick this up and get the token.
        } else if (permission === 'denied') {
          toast({
            variant: 'destructive',
            title: 'Notification Access Denied',
            description: 'Please enable notifications to stay updated.',
          });
        }
      }
    } catch (error) {
        console.error('Error requesting notifications:', error);
    }

    // 3. Camera (Optional, good to prime the user but not essential on startup)
    // We can let features that need the camera request it on-demand.
    // This avoids asking for too much upfront.
  };

  return (
    <>
      <AlertDialog open={showPermissionDialog} onOpenChange={setShowPermissionDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enhance Your Eatalyft Experience</AlertDialogTitle>
            <AlertDialogDescription>
             To provide the best service, Eatalyft works best with the following permissions:
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <MapPin />
              </div>
              <div>
                <h4 className="font-semibold">Location</h4>
                <p className="text-sm text-muted-foreground">Find nearby services, drivers, and restaurants.</p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bell />
              </div>
              <div>
                <h4 className="font-semibold">Notifications</h4>
                <p className="text-sm text-muted-foreground">Get real-time updates on your rides and orders.</p>
              </div>
            </div>
             <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Camera />
              </div>
              <div>
                <h4 className="font-semibold">Camera (Optional)</h4>
                <p className="text-sm text-muted-foreground">To scan QR codes and update your profile picture.</p>
              </div>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogAction onClick={requestAllPermissions} className="w-full">
              Allow Access
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {children}
    </>
  );
}
