'use client';

/**
 * RoleDock — the single shared mobile nav bar for every role app.
 * Same FloatingDock chrome (notch + bubble, keyboard/scroll aware) on all
 * mobile views; per-role tabs/center action mirror the legacy pills verbatim.
 */
import * as React from 'react';
import { usePathname } from 'next/navigation';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Zap } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { bottomPillMatch } from '@/components/nav';
import { FloatingDock, type DockCenterAction, type DockItem } from './FloatingDock';
import { ROLE_DOCK, type RoleDockKey } from './role-dock-config';

type ToggleRole = 'vendor' | 'agent' | 'hotel' | 'handyman' | 'nanny';

const TOGGLE_COPY: Record<ToggleRole, { on: string; off: string; onDesc: string; offDesc: string }> = {
  vendor: {
    on: 'Kitchen Live ⚡', off: 'Terminal Offline',
    onDesc: 'Broadcasting your kitchen node to the grid.', offDesc: 'Missions paused.',
  },
  agent: {
    on: 'Grid Active ⚡', off: 'Going Offline',
    onDesc: 'You are now visible to the dispatch hub.', offDesc: 'Mission radar paused.',
  },
  hotel: {
    on: 'Node Online ⚡', off: 'Terminal Passive',
    onDesc: 'Broadcasting property to the grid.', offDesc: 'Missions paused.',
  },
  handyman: {
    on: 'Grid Active ⚡', off: 'Going Offline',
    onDesc: 'Your hub is now visible to customers.', offDesc: 'Mission discovery paused.',
  },
  nanny: {
    on: 'Care Node Active ⚡', off: 'Going Offline',
    onDesc: 'Your hub is now visible to families.', offDesc: 'Mission discovery paused.',
  },
};

function isToggleRole(role: string): role is ToggleRole {
  return role === 'vendor' || role === 'agent' || role === 'hotel' || role === 'handyman' || role === 'nanny';
}

/** Live presence toggle for vendor/agent/hotel/handyman/nanny center slots. */
function usePresenceToggle(role: RoleDockKey | null): { active: boolean; onToggle: () => void } {
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const collection =
    role === 'vendor' ? 'vendors'
    : role === 'agent' ? 'delivery_agents'
    : role === 'hotel' ? 'hotels'
    : role === 'handyman' ? 'handymen'
    : role === 'nanny' ? 'nannies'
    : null;

  const ref = useMemoFirebase(() => {
    if (!user || !firestore || !collection) return null;
    return doc(firestore, collection, user.uid);
  }, [user, firestore, collection]);

  const { data } = useDoc<any>(ref);

  const active = collection === 'vendors' ? data?.isOpen === true
    : collection === 'hotels' ? data?.status === 'active'
    : collection ? data?.isOnline === true
    : false;

  const onToggle = React.useCallback(async () => {
    if (!ref || !data || !collection || !role || !isToggleRole(role)) return;
    try {
      if (collection === 'vendors') {
        await updateDoc(ref, { isOpen: !active, updatedAt: serverTimestamp() });
      } else if (collection === 'hotels') {
        await updateDoc(ref, { status: active ? 'suspended' : 'active', updatedAt: serverTimestamp() });
      } else {
        await updateDoc(ref, {
          isOnline: !active,
          availability: !active ? 'available' : 'offline',
          updatedAt: serverTimestamp(),
        });
      }
      const copy = TOGGLE_COPY[role];
      toast({ title: !active ? copy.on : copy.off, description: !active ? copy.onDesc : copy.offDesc });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Sync Error', description: e?.message ?? 'Toggle failed' });
    }
  }, [ref, data, collection, role, active, toast]);

  return { active, onToggle };
}

/** Resolve agency manager vs sub-agent from the users doc (legacy AgencyNav behavior). */
function useAgencyDockKey(enabled: boolean): RoleDockKey {
  const { user } = useUser();
  const firestore = useFirestore();
  const [role, setRole] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!enabled || !user || !firestore) return;
    let live = true;
    getDoc(doc(firestore, 'users', user.uid)).then((snap) => {
      if (live && snap.exists()) setRole(snap.data().role ?? null);
    });
    return () => { live = false; };
  }, [enabled, user, firestore]);

  return role === 'sub_agent' ? 'sub_agent' : 'agency_manager';
}

/** First tab whose href matches the pathname (exact or child), else the first tab. */
export function dockActiveKey(items: Array<{ key: string; href: string }>, pathname: string): string {
  return items.find((t) => bottomPillMatch(pathname, t.href))?.key ?? items[0]?.key ?? '';
}

export interface RoleDockProps {
  /** 'agency' auto-resolves manager vs sub-agent; otherwise a concrete role key. */
  role: RoleDockKey | 'agency';
  /** Override tabs (PanelShell passes its permission-filtered items). */
  items?: DockItem[];
  /** Override the role-default center action. */
  centerAction?: DockCenterAction;
  ariaLabel?: string;
}

export function RoleDock({ role, items: itemsOverride, centerAction: centerOverride, ariaLabel }: RoleDockProps) {
  const pathname = usePathname();
  const agencyKey = useAgencyDockKey(role === 'agency');
  const resolved: RoleDockKey = role === 'agency' ? agencyKey : role;
  const toggle = usePresenceToggle(isToggleRole(resolved) ? (resolved as ToggleRole) : null);

  const config = ROLE_DOCK[resolved];

  const items: DockItem[] = React.useMemo(() => {
    if (itemsOverride) return itemsOverride;
    return config.tabs.map((t) => ({
      key: t.key,
      label: t.label,
      href: t.href,
      icon: <t.Icon size={24} />,
      iconActive: <t.Icon size={24} />,
    }));
  }, [itemsOverride, config]);

  const centerAction: DockCenterAction | undefined = centerOverride
    ?? (isToggleRole(resolved)
      ? { kind: 'toggle', label: 'Passive', activeLabel: 'Broadcasting', Icon: Zap, active: toggle.active, onToggle: toggle.onToggle, ariaLabel: 'Toggle availability' }
      : config.centerLink
        ? { kind: 'link', label: config.centerLink.label, href: config.centerLink.href, Icon: config.centerLink.Icon, ariaLabel: config.centerLink.ariaLabel }
        : undefined);

  const activeKey = dockActiveKey(items, pathname);

  return (
    <div className="md:hidden">
      <FloatingDock items={items} activeKey={activeKey} ariaLabel={ariaLabel ?? 'Primary'} centerAction={centerAction} />
    </div>
  );
}

export default RoleDock;
