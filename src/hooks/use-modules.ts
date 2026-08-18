'use client';

import { useMemo } from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import { MODULE_DEFINITIONS, type ModuleSlug } from '@/lib/modules-config';

export interface ModuleState {
  id: string;
  slug: ModuleSlug;
  name: string;
  isActive: boolean;
  updatedAt?: any;
  updatedBy?: string;
}

export function useModules() {
  const firestore = useFirestore();

  const modulesQuery = useMemoFirebase(
    () => (firestore ? query(collection(firestore, 'system/settings/modules')) : null),
    [firestore]
  );

  const { data: rawModules, isLoading } = useCollection<any>(modulesQuery);

  const modules = useMemo<ModuleState[]>(() => {
    return MODULE_DEFINITIONS.map(def => {
      const stored = rawModules?.find(m => m.id === def.slug || m.slug === def.slug);
      return {
        id: def.slug,
        slug: def.slug,
        name: def.name,
        isActive: stored ? stored.isActive !== false : (def.defaultActive ?? true),
        updatedAt: stored?.updatedAt,
        updatedBy: stored?.updatedBy,
      };
    });
  }, [rawModules]);

  const isModuleActive = (slug: ModuleSlug): boolean => {
    const mod = modules.find(m => m.slug === slug);
    return mod ? mod.isActive : true;
  };

  return { modules, isLoading, isModuleActive };
}
