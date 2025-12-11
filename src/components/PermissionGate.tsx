'use client';

import { useEffect, useState } from 'react';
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

export default function PermissionGate({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [permissionsRequested, setPermissionsRequested] = useState(false);

  useEffect(() => {
    // Check if we've already asked for permissions in this session
    if (sessionStorage.getItem('permissionsRequested')) {
      setPermissionsRequested(true);
    } else {
      setShowPermissionDialog(true);
    }
  }, []);

  const requestAllPermissions = async () => {
    setShowPermissionDialog(false);
    sessionStorage.setItem('permissionsRequested', 'true');
    setPermissionsRequested(true);

    // 1. Location
    try {
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {}, // Success, do nothing
          () => { // Error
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
      if ('Notification' in window && Notification.permission !== 'granted') {
        const permission = await Notification.requestPermission();
        if (permission === 'denied') {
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

    // 3. Camera
    try {
      if ('mediaDevices' in navigator && 'getUserMedia' in navigator.mediaDevices) {
        await navigator.mediaDevices.getUserMedia({ video: true });
      }
    } catch (error) {
      toast({
          variant: 'destructive',
          title: 'Camera Access Denied',
          description: 'Please enable camera permissions for features like profile picture updates or scanning.',
      });
      console.error('Error requesting camera:', error);
    }
  };

  return (
    <>
      <AlertDialog open={showPermissionDialog} onOpenChange={setShowPermissionDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permissions Required for Eatalyft</AlertDialogTitle>
            <AlertDialogDescription>
              To provide the best experience, Eatalyft needs access to your device's features. We require permissions for:
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <MapPin />
              </div>
              <div>
                <h4 className="font-semibold">Location</h4>
                <p className="text-sm text-muted-foreground">To find nearby services, drivers, and restaurants.</p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bell />
              </div>
              <div>
                <h4 className="font-semibold">Notifications</h4>
                <p className="text-sm text-muted-foreground">To alert you about your ride status, order updates, and promotions.</p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Camera />
              </div>
              <div>
                <h4 className="font-semibold">Camera</h4>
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
