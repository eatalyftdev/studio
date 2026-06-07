'use client';

/**
 * @fileOverview LocationPermissionBanner
 *
 * Shown on driver and agent dashboards when GPS permission is not yet granted
 * or when background location is unavailable.
 *
 * Renders nothing when permission is already granted on a device where
 * background location works well (Android Chrome installed PWA).
 */

import { useState } from 'react';
import { MapPin, X, Smartphone, AlertTriangle, CheckCircle2, Loader2, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLocationPermission } from '@/hooks/use-location-permission';

interface LocationPermissionBannerProps {
  /** 'driver' | 'agent' — affects the copy */
  role?: 'driver' | 'agent';
  /** Extra class names for the banner wrapper */
  className?: string;
}

export function LocationPermissionBanner({ role = 'driver', className }: LocationPermissionBannerProps) {
  const { permission, isStandalone, isAndroidChrome, isIOS, requestPermission, isRequesting, guidance } = useLocationPermission();
  const [dismissed, setDismissed] = useState(false);
  const [showSteps, setShowSteps]  = useState(false);

  // Don't render when:
  // • Permission is already granted AND (not Android Chrome OR already standalone)
  // • User dismissed
  // • Unknown state — wait for the Permissions API
  if (dismissed) return null;
  if (permission === 'unknown') return null;
  if (permission === 'granted' && (!isAndroidChrome || isStandalone)) return null;

  const isBlocked  = permission === 'denied';
  const isGranted  = permission === 'granted'; // granted but needs standalone upgrade
  const needsPrompt = permission === 'prompt';

  const roleLabel = role === 'driver' ? 'drivers' : 'agents';

  // Android steps for "always on" background location
  const androidSteps = [
    'Open Android Settings on your device.',
    'Go to Apps → EataLyft (or your browser → this site).',
    'Tap Permissions → Location.',
    'Select "Allow all the time".',
    'Return to this page — GPS tracking will activate automatically.',
  ];

  // Chrome browser steps for granting location
  const browserSteps = [
    'Click the lock icon (🔒) in the browser address bar.',
    'Select "Site settings" or "Permissions".',
    'Set "Location" to "Allow".',
    'Reload the page.',
  ];

  return (
    <div
      className={cn(
        'relative w-full rounded-2xl border px-5 py-4 text-sm shadow-sm',
        isBlocked
          ? 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800 dark:text-red-200'
          : isGranted
            ? 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/30 dark:border-blue-800 dark:text-blue-200'
            : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200',
        className,
      )}
    >
      {/* Dismiss */}
      {!isBlocked && (
        <button
          onClick={() => setDismissed(true)}
          className="absolute top-3 right-3 rounded-lg p-1 opacity-60 hover:opacity-100 transition-opacity"
          aria-label="Dismiss"
        >
          <X size={14} />
        </button>
      )}

      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className={cn(
          'mt-0.5 shrink-0 size-9 rounded-xl flex items-center justify-center',
          isBlocked  ? 'bg-red-100  dark:bg-red-900/50'  :
          isGranted  ? 'bg-blue-100 dark:bg-blue-900/50' :
                       'bg-amber-100 dark:bg-amber-900/50'
        )}>
          {isBlocked
            ? <AlertTriangle size={16} />
            : isGranted
              ? <Info size={16} />
              : <MapPin size={16} />}
        </div>

        <div className="flex-1 min-w-0">
          {/* Title */}
          <p className="font-bold text-[13px] leading-tight mb-1">
            {isBlocked
              ? 'Location Access Blocked'
              : isGranted
                ? 'Enable Background GPS'
                : `GPS Required for ${role === 'driver' ? 'Driver' : 'Agent'} Mode`}
          </p>

          {/* Guidance */}
          <p className="text-[12px] leading-relaxed opacity-80 mb-3">
            {guidance}
          </p>

          {/* iOS notice */}
          {isIOS && permission === 'granted' && (
            <div className="flex items-center gap-2 text-[11px] opacity-70 mb-3">
              <Smartphone size={12} />
              <span>For uninterrupted tracking, use the EataLyft mobile app.</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {needsPrompt && (
              <Button
                size="sm"
                className="h-8 text-[11px] font-bold uppercase tracking-wider rounded-xl"
                onClick={() => requestPermission()}
                disabled={isRequesting}
              >
                {isRequesting
                  ? <><Loader2 size={12} className="mr-1.5 animate-spin" /> Requesting…</>
                  : <><MapPin size={12} className="mr-1.5" /> Grant Location</>}
              </Button>
            )}

            {isBlocked && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-[11px] font-bold uppercase tracking-wider rounded-xl border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => setShowSteps(s => !s)}
              >
                {showSteps ? 'Hide steps' : 'How to fix'}
              </Button>
            )}

            {isGranted && isAndroidChrome && !isStandalone && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-[11px] font-bold uppercase tracking-wider rounded-xl"
                onClick={() => setShowSteps(s => !s)}
              >
                {showSteps ? 'Hide steps' : 'Enable background GPS'}
              </Button>
            )}
          </div>

          {/* Step-by-step instructions */}
          {showSteps && (
            <ol className="mt-3 space-y-1.5 list-none">
              {(isBlocked ? browserSteps : androidSteps).map((step, i) => (
                <li key={i} className="flex items-start gap-2 text-[11px]">
                  <span className={cn(
                    'shrink-0 size-5 rounded-full flex items-center justify-center font-black text-[9px]',
                    isBlocked
                      ? 'bg-red-200  text-red-700  dark:bg-red-800  dark:text-red-200'
                      : 'bg-blue-200 text-blue-700 dark:bg-blue-800 dark:text-blue-200'
                  )}>
                    {i + 1}
                  </span>
                  <span className="opacity-80 leading-tight mt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
