/**
 * POST /api/admin/seed-app-config
 * One-time seed of default remote config and screen config keys into Firestore.
 * Idempotent — skips keys that already exist.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';

const DEFAULT_REMOTE_CONFIGS = [
  { configKey: 'maintenance_mode', configValue: { enabled: false, message: "We'll be back soon." }, description: 'App-wide maintenance banner' },
  { configKey: 'feature_flags',    configValue: { new_chat_ui: false, parcel_v2: true }, description: 'Feature toggles' },
  { configKey: 'app_banner',       configValue: { show: false, text: '', color: '#E53935', url: '' }, description: 'Promotional banner' },
  { configKey: 'min_app_version',  configValue: { user: '1.0.0', driver: '1.0.0', agent: '1.0.0', vendor: '1.0.0' }, description: 'Minimum app version gate' },
  { configKey: 'support_contact',  configValue: { phone: '+237676998732', whatsapp: '+237676998732' }, description: 'Support contact overrides' },
  { configKey: 'ride_config',      configValue: { base_fare: 500, per_km: 150, currency: 'XAF' }, description: 'Ride fare configuration' },
  { configKey: 'delivery_config',  configValue: { min_order: 1000, delivery_fee_base: 500 }, description: 'Delivery configuration' },
];

const DEFAULT_SCREENS = [
  { app: 'user',   screenKey: 'home',          label: 'Home',          isVisible: true, sortOrder: 0, icon: 'Home' },
  { app: 'user',   screenKey: 'orders',        label: 'Orders',        isVisible: true, sortOrder: 1, icon: 'ShoppingBag' },
  { app: 'user',   screenKey: 'ride',          label: 'Ride',          isVisible: true, sortOrder: 2, icon: 'Car' },
  { app: 'user',   screenKey: 'wallet',        label: 'Wallet',        isVisible: true, sortOrder: 3, icon: 'Wallet' },
  { app: 'user',   screenKey: 'profile',       label: 'Profile',       isVisible: true, sortOrder: 4, icon: 'User' },
  { app: 'driver', screenKey: 'home',          label: 'Home',          isVisible: true, sortOrder: 0, icon: 'Home' },
  { app: 'driver', screenKey: 'earnings',      label: 'Earnings',      isVisible: true, sortOrder: 1, icon: 'TrendingUp' },
  { app: 'driver', screenKey: 'history',       label: 'History',       isVisible: true, sortOrder: 2, icon: 'Clock' },
  { app: 'driver', screenKey: 'documents',     label: 'Documents',     isVisible: true, sortOrder: 3, icon: 'FileText' },
  { app: 'driver', screenKey: 'profile',       label: 'Profile',       isVisible: true, sortOrder: 4, icon: 'User' },
  { app: 'agent',  screenKey: 'home',          label: 'Home',          isVisible: true, sortOrder: 0, icon: 'Home' },
  { app: 'agent',  screenKey: 'deliveries',    label: 'Deliveries',    isVisible: true, sortOrder: 1, icon: 'Package' },
  { app: 'agent',  screenKey: 'earnings',      label: 'Earnings',      isVisible: true, sortOrder: 2, icon: 'TrendingUp' },
  { app: 'agent',  screenKey: 'profile',       label: 'Profile',       isVisible: true, sortOrder: 3, icon: 'User' },
  { app: 'vendor', screenKey: 'dashboard',     label: 'Dashboard',     isVisible: true, sortOrder: 0, icon: 'LayoutDashboard' },
  { app: 'vendor', screenKey: 'orders',        label: 'Orders',        isVisible: true, sortOrder: 1, icon: 'ShoppingBag' },
  { app: 'vendor', screenKey: 'menu',          label: 'Menu',          isVisible: true, sortOrder: 2, icon: 'UtensilsCrossed' },
  { app: 'vendor', screenKey: 'settings',      label: 'Settings',      isVisible: true, sortOrder: 3, icon: 'Settings' },
];

export const POST = withAuth(async (_req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  let seededConfigs = 0;
  let seededScreens = 0;

  const batch = db.batch();

  for (const cfg of DEFAULT_REMOTE_CONFIGS) {
    const ref  = db.collection('app_remote_config').doc(cfg.configKey);
    const snap = await ref.get();
    if (!snap.exists) {
      batch.set(ref, {
        ...cfg,
        targetApps:  ['user', 'driver', 'agent', 'vendor'],
        targetRoles: [],
        isActive:    true,
        updatedBy:   decoded.uid,
        updatedAt:   FieldValue.serverTimestamp(),
        createdAt:   FieldValue.serverTimestamp(),
      });
      seededConfigs++;
    }
  }

  for (const screen of DEFAULT_SCREENS) {
    const docId = `${screen.app}_${screen.screenKey}`;
    const ref   = db.collection('app_screen_config').doc(docId);
    const snap  = await ref.get();
    if (!snap.exists) {
      batch.set(ref, {
        ...screen,
        updatedBy: decoded.uid,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
      });
      seededScreens++;
    }
  }

  await batch.commit();

  return NextResponse.json({
    success: true,
    seededConfigs,
    seededScreens,
    message: `Seeded ${seededConfigs} config keys and ${seededScreens} screen configs.`,
  });
}, { requireRole: 'admin' });
