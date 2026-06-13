'use client';

/**
 * Admin Modules System — toggle service visibility on the user dashboard.
 */

import React, { useState } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, updateDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase';
import {
  Utensils, Car, Package, Bus, Hotel, Wrench, Loader2, Layers,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type ModuleId = 'food' | 'rides' | 'parcels' | 'bus' | 'hotels' | 'services';

interface ServiceModule {
  id: string;
  label: string;
  icon: string;
  isActive: boolean;
  updatedAt?: any;
  updatedBy?: string;
}

const MODULE_META: Record<ModuleId, { icon: React.ReactNode; description: string; color: string }> = {
  food:     { icon: <Utensils size={24} />, description: 'Food delivery, restaurants & menus', color: 'text-orange-500 bg-orange-500/10' },
  rides:    { icon: <Car size={24} />,      description: 'Ride-hailing and taxi bookings', color: 'text-blue-500 bg-blue-500/10' },
  parcels:  { icon: <Package size={24} />,  description: 'Parcel and package delivery', color: 'text-purple-500 bg-purple-500/10' },
  bus:      { icon: <Bus size={24} />,      description: 'Intercity bus tickets & agencies', color: 'text-green-500 bg-green-500/10' },
  hotels:   { icon: <Hotel size={24} />,    description: 'Hotel and accommodation bookings', color: 'text-pink-500 bg-pink-500/10' },
  services: { icon: <Wrench size={24} />,   description: 'Home services, handymen & more', color: 'text-yellow-500 bg-yellow-500/10' },
};

const DEFAULT_MODULES: Array<{ id: ModuleId; label: string }> = [
  { id: 'food',     label: 'Food Delivery' },
  { id: 'rides',    label: 'Rides' },
  { id: 'parcels',  label: 'Parcels' },
  { id: 'bus',      label: 'Bus Travel' },
  { id: 'hotels',   label: 'Hotels' },
  { id: 'services', label: 'Services' },
];

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      disabled={disabled}
      className={cn(
        'relative w-12 h-6 rounded-full transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        checked ? 'bg-emerald-500' : 'bg-border',
        disabled && 'opacity-50 cursor-not-allowed',
      )}
    >
      <span className={cn(
        'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-300',
        checked ? 'translate-x-6' : 'translate-x-0',
      )} />
    </button>
  );
}

export default function AdminModulesPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [toggling, setToggling] = useState<string | null>(null);

  const modulesQ = useMemoFirebase(() => firestore ? collection(firestore, 'modules') : null, [firestore]);
  const { data: modules, isLoading } = useCollection<ServiceModule>(modulesQ);

  if (isChecking || isLoading) return <LoadingSpinner />;

  const moduleMap = new Map((modules || []).filter(m => m.id !== '_init').map(m => [m.id, m]));

  const handleToggle = async (moduleId: string, currentState: boolean) => {
    if (!firestore || toggling) return;
    setToggling(moduleId);
    try {
      const ref = doc(firestore, 'modules', moduleId);
      await setDoc(ref, {
        id: moduleId,
        isActive: !currentState,
        updatedAt: serverTimestamp(),
        updatedBy: user?.uid ?? 'admin',
      }, { merge: true });
      toast({
        title: `${moduleId} ${!currentState ? 'enabled' : 'disabled'}`,
        description: `The ${moduleId} module is now ${!currentState ? 'visible to users' : 'hidden from users'}.`,
      });
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setToggling(null);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10">
            <Layers size={22} className="text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-black">Service Modules</h1>
            <p className="text-sm text-muted-foreground">Toggle services on/off — changes reflect instantly on user dashboards</p>
          </div>
        </div>

        {/* Module cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DEFAULT_MODULES.map(({ id, label }) => {
            const meta = MODULE_META[id];
            const data = moduleMap.get(id);
            const isActive = data?.isActive ?? true;
            const isToggling = toggling === id;

            return (
              <div
                key={id}
                className={cn(
                  'rounded-2xl border-2 p-5 transition-all duration-300',
                  isActive
                    ? 'border-emerald-500/30 bg-card shadow-sm shadow-emerald-500/5'
                    : 'border-border/30 bg-secondary/20 opacity-70',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={cn('p-3 rounded-xl', meta.color)}>
                    {meta.icon}
                  </div>
                  {isToggling ? (
                    <Loader2 size={20} className="animate-spin text-muted-foreground mt-1" />
                  ) : (
                    <Toggle checked={isActive} onChange={() => handleToggle(id, isActive)} />
                  )}
                </div>
                <div className="mt-4 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-sm">{label}</h3>
                    <span className={cn(
                      'text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full',
                      isActive ? 'bg-emerald-500/15 text-emerald-600' : 'bg-secondary text-muted-foreground',
                    )}>{isActive ? 'Active' : 'Off'}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{meta.description}</p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground text-center pb-4">
          Disabling a module hides it from user dashboards in real-time and blocks access to its routes.
        </p>
      </div>
    </div>
  );
}
