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
import { MapPin, Bell, AlertTriangle, ExternalLink } from 'lucide-react';
import { hasRequestedPermissions, setPermissionsRequested } from '@/lib/permissions-store';
import { useFCM } from '@/hooks/use-fcm';
import { Button } from '@/components/ui/button';

const PERMISSION_EXEMPT_PATHS = [
  '/',
  '/listings',
  '/explore',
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
  '/care',
  '/handyman',
  '/nanny',
  '/store',
  '/station',
  '/shop',
  '/realtor',
  '/creator',
  '/bus',
  '/staff',
  '/signup',
  '/login',
  '/user/login',
  '/user/signup',
  '/forgot-password',
  '/verify-email',
];

type DeniedPermission = 'location' | 'notifications';

function getBrowserSettingsGuide(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;
  if (/chrome|chromium/i.test(ua) && !/edg/i.test(ua)) {
    return 'Click the lock icon in your address bar → Site settings → enable Location & Notifications.';
  }
  if (/firefox/i.test(ua)) {
    return 'Click the shield icon in your address bar → Permissions → allow Location & Notifications.';
  }
  if (/safari/i.test(ua) && !/chrome/i.test(ua)) {
    return 'Go to Settings → Safari → select this website → allow Location & Notifications.';
  }
  if (/edg/i.test(ua)) {
    return 'Click the lock icon → Permissions for this site → enable Location & Notifications.';
  }
  return 'Open your browser settings, find this site under Permissions, and allow Location & Notifications.';
}

export default function PermissionGate({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const pathname = usePathname();
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [showDeniedGuide, setShowDeniedGuide] = useState(false);
  const [deniedList, setDeniedList] = useState<DeniedPermission[]>([]);

  const { fcmToken, error: fcmError } = useFCM();

  useEffect(() => {
    if (PERMISSION_EXEMPT_PATHS.some((p) => pathname === p || pathname?.startsWith(p + '/'))) return;
    if (!hasRequestedPermissions()) {
      setShowPermissionDialog(true);
    }
  }, [pathname]);

  const requestAllPermissions = async () => {
    setShowPermissionDialog(false);
    setPermissionsRequested();

    const denied: DeniedPermission[] = [];

    // 1. Location
    try {
      if ('geolocation' in navigator) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => {
              toast({
                title: 'Location Enabled',
                description: 'We can now find the best services near you.',
              });
              resolve();
            },
            () => {
              denied.push('location');
              resolve();
            }
          );
        });
      }
    } catch {}

    // 2. Notifications
    try {
      if ('Notification' in window) {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          toast({
            title: 'Notifications Active',
            description: 'You will receive real-time updates on your trips and orders.',
          });
        } else if (permission === 'denied') {
          denied.push('notifications');
        }
      }
    } catch {}

    // Show re-enable guide if any permission was denied
    if (denied.length > 0) {
      setDeniedList(denied);
      setShowDeniedGuide(true);
    }
  };

  const permissionLabel: Record<DeniedPermission, string> = {
    location: 'Location Access',
    notifications: 'Push Notifications',
  };

  const permissionDesc: Record<DeniedPermission, string> = {
    location: 'Enable location access to connect you with nearby services and ensure real-time tracking.',
    notifications: 'Turn on notifications to receive instant updates about your rides, messages, and activity.',
  };

  const permissionIcon: Record<DeniedPermission, React.ReactNode> = {
    location: <MapPin className="h-5 w-5 text-amber-400" />,
    notifications: <Bell className="h-5 w-5 text-amber-400" />,
  };

  return (
    <>
      {/* Initial permission request dialog */}
      <AlertDialog open={showPermissionDialog} onOpenChange={setShowPermissionDialog}>
        <AlertDialogContent className="bg-background-dark border-card-border max-w-[90vw] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white text-2xl font-bold tracking-tight">
              Unlock Full Experience
            </AlertDialogTitle>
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
                <p className="text-xs text-white/50 leading-relaxed">
                  Enable location access to connect you with nearby services and ensure real-time tracking.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4 bg-surface-dark p-4 rounded-xl border border-white/5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bell className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h4 className="font-bold text-white text-sm">Instant Alerts</h4>
                <p className="text-xs text-white/50 leading-relaxed">
                  Turn on notifications to receive instant updates about your rides, messages, and activity.
                </p>
              </div>
            </div>
          </div>
          <AlertDialogFooter className="flex-col gap-2">
            <AlertDialogAction
              onClick={requestAllPermissions}
              className="w-full h-12 bg-primary hover:bg-red-600 font-bold uppercase tracking-widest text-sm shadow-lg shadow-primary/20"
            >
              Enable Smart Services
            </AlertDialogAction>
            <Button
              variant="ghost"
              className="w-full h-10 text-white/40 text-xs hover:text-white/60"
              onClick={() => { setShowPermissionDialog(false); setPermissionsRequested(); }}
            >
              Not now
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Denied permissions re-enable guide */}
      <AlertDialog open={showDeniedGuide} onOpenChange={setShowDeniedGuide}>
        <AlertDialogContent className="bg-background-dark border-card-border max-w-[90vw] rounded-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
              </div>
              <AlertDialogTitle className="text-white text-xl font-bold tracking-tight">
                Permissions Blocked
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-white/50 text-sm">
              Some permissions were denied. You can re-enable them anytime in your browser settings.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-3 py-3">
            {deniedList.map((perm) => (
              <div key={perm} className="flex items-start gap-3 bg-amber-500/5 border border-amber-500/15 p-3.5 rounded-xl">
                <div className="mt-0.5">{permissionIcon[perm]}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white text-sm">{permissionLabel[perm]} Denied</p>
                  <p className="text-xs text-white/50 mt-0.5 leading-relaxed">{permissionDesc[perm]}</p>
                </div>
              </div>
            ))}

            <div className="bg-surface-dark border border-white/5 p-3.5 rounded-xl">
              <p className="text-xs font-bold text-white/70 uppercase tracking-widest mb-2">How to re-enable</p>
              <p className="text-xs text-white/50 leading-relaxed">{getBrowserSettingsGuide()}</p>
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogAction
              className="w-full h-11 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 font-bold uppercase tracking-widest text-xs"
              onClick={() => setShowDeniedGuide(false)}
            >
              Got it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {children}
    </>
  );
}
