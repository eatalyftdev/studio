'use client';

/**
 * Module-gated service cards — reads Firestore modules collection in real-time.
 * Only renders cards for modules where isActive === true.
 */

import React from 'react';
import Link from 'next/link';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Car, Utensils, Package, Bus, Hotel, Wrench, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type ModuleId = 'food' | 'rides' | 'parcels' | 'bus' | 'hotels' | 'services';

interface ServiceModule {
  id: string;
  label: string;
  isActive: boolean;
}

const MODULE_CONFIG: Record<ModuleId, {
  icon: React.ElementType;
  label: string;
  href: string;
  gradient: string;
  emoji: string;
}> = {
  rides:    { icon: Car,      label: 'Rides',     href: '/ride',    gradient: 'from-blue-500 to-blue-600',     emoji: '🚗' },
  food:     { icon: Utensils, label: 'Food',      href: '/food',    gradient: 'from-orange-500 to-red-500',    emoji: '🍔' },
  parcels:  { icon: Package,  label: 'Parcels',   href: '/parcel',  gradient: 'from-purple-500 to-violet-600', emoji: '📦' },
  bus:      { icon: Bus,      label: 'Bus',       href: '/bus',     gradient: 'from-green-500 to-emerald-600', emoji: '🚌' },
  hotels:   { icon: Hotel,    label: 'Hotels',    href: '/hotels',  gradient: 'from-pink-500 to-rose-600',     emoji: '🏨' },
  services: { icon: Wrench,   label: 'Services',  href: '/services', gradient: 'from-yellow-500 to-amber-600',  emoji: '🔧' },
};

const MODULE_ORDER: ModuleId[] = ['rides', 'food', 'parcels', 'bus', 'hotels', 'services'];

export function ModuleGatedDashboard() {
  const firestore = useFirestore();
  const modulesRef = useMemoFirebase(() => firestore ? collection(firestore, 'modules') : null, [firestore]);
  const { data: modules } = useCollection<ServiceModule>(modulesRef);

  const moduleMap = new Map(
    (modules || []).filter(m => m.id !== '_init').map(m => [m.id, m]),
  );

  const activeModules = MODULE_ORDER.filter(id => {
    const m = moduleMap.get(id);
    return m === undefined ? true : m.isActive; // default to active if not in DB yet
  });

  if (activeModules.length === 0) {
    return (
      <div className="py-8 text-center text-muted-foreground text-sm">
        No services are currently available. Please check back later.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      {activeModules.map(id => {
        const cfg = MODULE_CONFIG[id];
        const Icon = cfg.icon;
        return (
          <Link
            key={id}
            href={cfg.href}
            className={cn(
              'relative flex flex-col justify-between rounded-2xl p-4 h-28 overflow-hidden',
              'bg-gradient-to-br shadow-sm active:scale-[0.97] transition-transform',
              cfg.gradient,
            )}
          >
            <div className="flex items-center justify-between">
              <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm">
                <Icon size={18} className="text-white" />
              </div>
              <ChevronRight size={16} className="text-white/60" />
            </div>
            <div>
              <p className="text-white font-black text-sm tracking-tight">{cfg.label}</p>
              <p className="text-white/70 text-[10px] font-medium">Tap to order</p>
            </div>
            <span className="absolute right-3 bottom-2 text-3xl opacity-20 select-none">{cfg.emoji}</span>
          </Link>
        );
      })}
    </div>
  );
}
