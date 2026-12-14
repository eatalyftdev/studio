import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CACHE_SECONDS = 60;
const DEFAULT_CONFIGS: Record<string, any> = {
  site_branding: { name: 'EataLyft', tagline: 'Cameroon’s connected services platform' },
  fx_pricing: { serviceFeeRate: 0.025, minimumFeeXaf: 0 },
  maintenance_mode: { enabled: false, message: 'We\'ll be back soon.' },
  feature_flags:    { new_chat_ui: false, parcel_v2: true },
  app_banner:       { show: false, text: '', color: '#E53935', url: '' },
  min_app_version:  { user: '1.0.0', driver: '1.0.0', agent: '1.0.0', vendor: '1.0.0' },
  support_contact:  { phone: '+237676998732', whatsapp: '+237676998732' },
  ride_config:      { base_fare: 500, per_km: 150, currency: 'XAF' },
  delivery_config:  { min_order: 1000, delivery_fee_base: 500 },
  scope_modules: {
    bus_transit: true,
    hotel_booking: true,
    handyman_services: true,
    nanny_services: true,
    payments: true,
    agent_delivery: true,
    agent_shopping: true,
    driver_rides: false,
    driver_food_delivery: false,
    driver_parcel_delivery: false,
    games_rewards: false,
  },
  games_policy: { monetaryRewards: false, gambling: false, cashOut: false, currency: 'XAF' },
};

/**
 * GET /api/app-config?app=user|driver|agent|vendor&role=<role>
 * Returns merged remote config for a given app + role.
 * Mobile apps call this on launch.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const app  = searchParams.get('app')  ?? 'user';
  const role = searchParams.get('role') ?? '';

  const db = getDb();
  const configs: Record<string, any> = { ...DEFAULT_CONFIGS };

  if (db) {
    try {
      const snap = await db
        .collection('app_remote_config')
        .where('isActive', '==', true)
        .get();

      snap.docs.forEach((doc) => {
        const d = doc.data();
        const targetApps: string[]  = d.targetApps  ?? ['user', 'driver', 'agent', 'vendor'];
        const targetRoles: string[] = d.targetRoles ?? [];

        const appMatch  = targetApps.includes(app);
        const roleMatch = targetRoles.length === 0 || targetRoles.includes(role);

        if (appMatch && roleMatch && d.isActive !== false) {
          configs[d.configKey] = d.configValue;
        }
      });
    } catch (err) {
      console.warn('[app-config] Firestore read failed, using defaults:', err);
    }
  }

  return NextResponse.json(
    { configs, fetchedAt: new Date().toISOString() },
    {
      headers: {
        'Cache-Control': `public, max-age=${CACHE_SECONDS}, stale-while-revalidate=30`,
      },
    },
  );
}
