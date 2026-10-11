'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { MapPin, Bell, AlertTriangle } from 'lucide-react';
import { hasRequestedPermissions, setPermissionsRequested } from '@/lib/permissions-store';
import { useFCM } from '@/hooks/use-fcm';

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
      {/* Non-blocking permission prompt.
          Deliberately NOT an AlertDialog: Radix engages react-remove-scroll
          while any dialog is open, which pins `body[data-scroll-locked]`
          (overflow:hidden; position:relative; overscroll-behavior:contain) and
          makes the whole page unscrollable. Auto-opening such a dialog on every
          first visit to a non-exempt path is what produced the 14 CRITICAL
          scroll-locked findings — /tracking, /contact, /privacy, /payments and
          every /services/* marketing page. The prompt now renders in normal
          flow at the top, so it keeps its conversion intent, keeps scrolling,
          and never competes with the fixed bottom-UI stack. */}
      {showPermissionDialog && (
        <div className="w-full border-b border-amber-500/25 bg-surface-dark px-4 py-4 sm:px-6">
          <div className="mx-auto w-full max-w-3xl rounded-2xl border border-white/5 bg-background-dark p-5 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <MapPin className="h-5 w-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  Unlock Full Experience
                </h2>
                <p className="mt-1 text-sm font-medium leading-relaxed text-[#cb9090]">
                  Eatalyft works best when we can communicate with you and know your location.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={requestAllPermissions}
                    className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-xs font-bold uppercase tracking-widest shadow-lg shadow-primary/20 transition-colors hover:bg-red-600 sm:w-auto"
                  >
                    Enable Smart Services
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPermissionDialog(false);
                      setPermissionsRequested();
                    }}
                    className="inline-flex h-12 w-full items-center justify-center rounded-xl px-5 text-xs font-medium text-white/40 transition-colors hover:text-white/60 sm:w-auto"
                  >
                    Not now
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Denied-permissions re-enable guide. Same reasoning as above: a modal
          here would re-lock the page the way the permission prompt did. */}
      {showDeniedGuide && (
        <div className="w-full border-b border-amber-500/25 bg-surface-dark px-4 py-4 sm:px-6">
          <div className="mx-auto w-full max-w-3xl rounded-2xl border border-white/5 bg-background-dark p-5 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
              </div>
              <h2 className="text-base font-bold tracking-tight text-white">Permissions Blocked</h2>
            </div>
            <p className="mt-2 text-sm text-white/50">
              Some permissions were denied. You can re-enable them anytime in your browser settings.
            </p>

            <div className="mt-4 space-y-3">
              {deniedList.map((perm) => (
                <div key={perm} className="flex items-start gap-3 rounded-xl border border-amber-500/15 bg-amber-500/5 p-3.5">
                  <div className="mt-0.5">{permissionIcon[perm]}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">{permissionLabel[perm]} Denied</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-white/50">{permissionDesc[perm]}</p>
                  </div>
                </div>
              ))}

              <div className="rounded-xl border border-white/5 bg-surface-dark p-3.5">
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-white/70">How to re-enable</p>
                <p className="text-xs leading-relaxed text-white/50">{getBrowserSettingsGuide()}</p>
              </div>

              <button
                type="button"
                onClick={() => setShowDeniedGuide(false)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 px-5 text-xs font-bold uppercase tracking-widest text-amber-400 transition-colors hover:bg-amber-500/20 sm:w-auto"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {children}
    </>
  );
}
