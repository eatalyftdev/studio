'use client';

/**
 * ModuleGate — client-side guard for module-specific pages.
 * Reads the `modules` Firestore collection in real-time.
 * If the module is inactive, renders a friendly "offline" screen.
 * Wraps any page-level component to block access without a full page reload.
 */

import React from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { ToggleLeft } from 'lucide-react';

type ModuleId = 'food' | 'rides' | 'parcels' | 'bus' | 'hotels' | 'services';

interface ServiceModule {
  id: string;
  label: string;
  isActive: boolean;
}

interface Props {
  moduleId: ModuleId;
  children: React.ReactNode;
}

export function ModuleGate({ moduleId, children }: Props) {
  const firestore = useFirestore();
  const modulesRef = useMemoFirebase(
    () => (firestore ? collection(firestore, 'modules') : null),
    [firestore],
  );
  const { data: modules, isLoading } = useCollection<ServiceModule>(modulesRef);

  if (isLoading || !modules) return <LoadingSpinner />;

  const mod = modules.find(m => m.id === moduleId);
  // If not in DB at all, default to active
  if (!mod || mod.isActive !== false) return <>{children}</>;

  const labels: Record<ModuleId, string> = {
    food:     'Food Delivery',
    rides:    'Ride Hailing',
    parcels:  'Parcel Delivery',
    bus:      'Bus Booking',
    hotels:   'Hotels',
    services: 'Home Services',
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-5">
      <div className="max-w-sm text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center">
          <ToggleLeft size={32} className="text-muted-foreground" />
        </div>
        <h2 className="text-2xl font-black">Service Unavailable</h2>
        <p className="text-muted-foreground text-sm">
          <strong>{labels[moduleId]}</strong> is currently paused for maintenance.
          Please check back later.
        </p>
        <p className="text-xs text-muted-foreground/50">Module: {moduleId}</p>
      </div>
    </div>
  );
}
