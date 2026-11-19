/**
 * EataLyft Health Checker
 * Central module for checking all platform services (monolith).
 * Primary data layer: Supabase. Firebase checks are optional (degraded, not down, when unconfigured).
 * Phase 1 monolith: rides/food/parcel execute in-app — health is derived
 * from the Supabase tables, not from retired Railway microservice URLs.
 */

export type ServiceStatus = 'up' | 'down' | 'degraded';

export interface ServiceResult {
  status: ServiceStatus;
  latencyMs: number;
  message?: string;
}

export interface HealthReport {
  status: 'healthy' | 'degraded' | 'down';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  services: Record<string, ServiceResult>;
}

const TIMEOUT_MS = 7000;
const startTime = Date.now();

async function pingUrl(url: string, label: string): Promise<ServiceResult> {
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'User-Agent': 'EataLyft-HealthChecker/1.0' },
      next: { revalidate: 0 },
    });
    clearTimeout(timer);
    const latencyMs = Date.now() - t0;
    if (res.ok || res.status < 500) {
      return { status: 'up', latencyMs };
    }
    console.warn(`[MONITOR] ${label} returned ${res.status}`);
    return { status: 'down', latencyMs, message: `HTTP ${res.status}` };
  } catch (err: any) {
    clearTimeout(timer);
    const latencyMs = Date.now() - t0;
    const msg = err?.name === 'AbortError' ? 'timeout after 7s' : err?.message || 'unreachable';
    console.error(`[MONITOR] ${label} DOWN — ${msg}`);
    return { status: 'down', latencyMs, message: msg };
  }
}

async function checkFirebase(): Promise<ServiceResult> {
  const t0 = Date.now();
  const projectId    = process.env.FIREBASE_PROJECT_ID;
  const clientEmail  = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY;
  // Firebase is optional — platform primary layer is now Supabase
  if (!projectId || !clientEmail || !privateKeyRaw) {
    return { status: 'degraded', latencyMs: 0, message: 'Firebase not configured (optional — platform uses Supabase)' };
  }
  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) {
      return { status: 'degraded', latencyMs: Date.now() - t0, message: 'Firebase Admin SDK not initialized' };
    }
    await db.doc('system/settings').get();
    return { status: 'up', latencyMs: Date.now() - t0 };
  } catch (err: any) {
    const msg = err?.message || 'Firestore unreachable';
    console.warn(`[MONITOR] firebase DEGRADED — ${msg}`);
    return { status: 'degraded', latencyMs: Date.now() - t0, message: msg };
  }
}

async function checkSupabaseTable(table: string, label: string): Promise<ServiceResult> {
  const t0 = Date.now();
  const supabaseUrl  = process.env.SUPABASE_URL;
  const serviceRole  = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRole) {
    return { status: 'degraded', latencyMs: 0, message: 'Supabase credentials not configured' };
  }
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (!admin) return { status: 'down', latencyMs: Date.now() - t0, message: 'Supabase admin client failed to init' };
    const { error } = await admin.from(table).select('id').limit(1);
    if (error) throw error;
    return { status: 'up', latencyMs: Date.now() - t0, message: `${label} OK` };
  } catch (err: any) {
    const msg = err?.message || `${table} unreachable`;
    console.error(`[MONITOR] ${label} DOWN — ${msg}`);
    return { status: 'down', latencyMs: Date.now() - t0, message: msg };
  }
}

function aggregateOverallStatus(results: Record<string, ServiceResult>): 'healthy' | 'degraded' | 'down' {
  const statuses = Object.values(results).map((r) => r.status);
  const downCount = statuses.filter((s) => s === 'down').length;
  const total = statuses.length;
  if (downCount === 0) return 'healthy';
  if (downCount >= Math.ceil(total * 0.6)) return 'down';
  return 'degraded';
}

async function checkMailgun(): Promise<ServiceResult> {
  const t0 = Date.now();
  const apiKey = process.env.MAILGUN_API_KEY;
  const domain = process.env.MAILGUN_DOMAIN;
  if (!apiKey || !domain) {
    return { status: 'down', latencyMs: 0, message: 'MAILGUN_API_KEY or MAILGUN_DOMAIN not set' };
  }
  try {
    const res = await fetch(`https://api.mailgun.net/v4/domains/${domain}`, {
      headers: { Authorization: `Basic ${Buffer.from(`api:${apiKey}`).toString('base64')}` },
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - t0;
    if (res.status === 200) return { status: 'up', latencyMs };
    if (res.status === 401) return { status: 'down', latencyMs, message: 'Invalid Mailgun API key' };
    // 404 means domain exists in Mailgun account but may not be verified — treat as degraded, not down
    if (res.status === 404) return { status: 'degraded', latencyMs, message: `Domain '${domain}' not yet added to Mailgun — add it at mailgun.com/app/domains` };
    return { status: 'down', latencyMs, message: `HTTP ${res.status}` };
  } catch (e: any) {
    return { status: 'down', latencyMs: Date.now() - t0, message: e.message };
  }
}

function checkS3(): ServiceResult {
  const configured = !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.S3_BUCKET_NAME
  );
  return configured
    ? { status: 'up', latencyMs: 0, message: `Bucket: ${process.env.S3_BUCKET_NAME}` }
    : { status: 'down', latencyMs: 0, message: 'AWS credentials or S3_BUCKET_NAME missing' };
}

const NOTCHPAY_BASE = 'https://api.notchpay.co';
const MESOMB_BASE = 'https://api.me-somb.com';

function looksLikePlaceholder(v: string): boolean {
  const l = v.trim().toLowerCase();
  return !v || l.startsWith('your-') || l.startsWith('replace-') || l.startsWith('xxx');
}

/**
 * Real reachability probe. Any HTTP response proves the provider is reachable;
 * 401/403 mean "reachable, credentials not attached by the probe" rather than
 * down. Only a network/timeout failure counts as `down`.
 */
async function probeProvider(
  url: string,
  label: string,
  timeoutMs = 4000
): Promise<ServiceResult> {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', signal: ctrl.signal, cache: 'no-store' });
    const latencyMs = Date.now() - t0;
    if (res.ok) return { status: 'up', latencyMs, message: `${label} reachable (HTTP ${res.status})` };
    if (res.status === 401 || res.status === 403) {
      return {
        status: 'up',
        latencyMs,
        message: `${label} reachable (HTTP ${res.status}; probe sends no credentials)`,
      };
    }
    if (res.status >= 500) {
      return { status: 'down', latencyMs, message: `${label} returned HTTP ${res.status}` };
    }
    return { status: 'degraded', latencyMs, message: `${label} returned HTTP ${res.status}` };
  } catch (err: unknown) {
    const latencyMs = Date.now() - t0;
    const name = (err as Error)?.name;
    const message =
      name === 'AbortError'
        ? `timeout after ${timeoutMs}ms`
        : ((err as Error)?.message ?? 'unreachable');
    return { status: 'down', latencyMs, message: `${label} unreachable: ${message}` };
  } finally {
    clearTimeout(timer);
  }
}

async function checkNotchpay(): Promise<ServiceResult> {
  const pub = process.env.NOTCHPAY_PUBLIC_KEY || '';
  const hash = process.env.NOTCHPAY_WEBHOOK_HASH || '';
  if (looksLikePlaceholder(pub) || looksLikePlaceholder(hash)) {
    return {
      status: 'down',
      latencyMs: 0,
      message: 'NOTCHPAY_PUBLIC_KEY / NOTCHPAY_WEBHOOK_HASH missing',
    };
  }
  const probe = await probeProvider(process.env.NOTCHPAY_API_BASE || NOTCHPAY_BASE, 'Notch Pay');
  return { ...probe, message: `${probe.message}; keys configured` };
}

async function checkMeSomb(): Promise<ServiceResult> {
  const app = process.env.MESOMB_APPLICATION_KEY || '';
  const access = process.env.MESOMB_ACCESS_KEY || '';
  const secret = process.env.MESOMB_SECRET_KEY || '';
  if ([app, access, secret].some(looksLikePlaceholder)) {
    return {
      status: 'down',
      latencyMs: 0,
      message: 'MESOMB_APPLICATION_KEY / ACCESS_KEY / SECRET_KEY missing',
    };
  }
  const probe = await probeProvider(process.env.MESOMB_API_BASE || MESOMB_BASE, 'MeSomb');
  return { ...probe, message: `${probe.message}; keys configured` };
}

function checkPush(): ServiceResult {
  const web = !!(process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) && !!process.env.VAPID_PRIVATE_KEY;
  const expo = !!process.env.EXPO_ACCESS_TOKEN;
  const fcm = !!process.env.FIREBASE_PROJECT_ID;
  const channels = [web && 'webpush', expo && 'expo', fcm && 'fcm'].filter(Boolean);
  if (channels.length === 0) {
    return { status: 'down', latencyMs: 0, message: 'No push channel configured (VAPID / EXPO_ACCESS_TOKEN)' };
  }
  return { status: 'up', latencyMs: 0, message: `Channels: ${channels.join(', ')}` };
}

function checkWhatsApp(): ServiceResult {
  const configured = !!(process.env.WHATSAPP_SYSTEM_USER_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  return configured
    ? { status: 'up', latencyMs: 0, message: 'Meta Cloud API sender configured' }
    : { status: 'down', latencyMs: 0, message: 'WHATSAPP_SYSTEM_USER_TOKEN / PHONE_NUMBER_ID missing' };
}

function checkKyc(): ServiceResult {
  const configured = !!(process.env.DIDIT_API_KEY || process.env.KYC_MASTER_KEY);
  return configured
    ? { status: 'up', latencyMs: 0, message: 'Didit provider configured' }
    : { status: 'down', latencyMs: 0, message: 'DIDIT_API_KEY / KYC_MASTER_KEY missing' };
}

function checkAuth(): ServiceResult {
  const configured = !!(
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  );
  return configured
    ? { status: 'up', latencyMs: 0, message: 'Firebase Admin SDK configured' }
    : { status: 'degraded', latencyMs: 0, message: 'Firebase Admin env missing' };
}

async function checkGateway(): Promise<ServiceResult> {
  const t0 = Date.now();
  const [notch, mesomb] = await Promise.all([checkNotchpay(), checkMeSomb()]);
  let fallbackNote = '';
  try {
    const { breakerSnapshot } = await import('@/lib/payments/router');
    const snap = breakerSnapshot();
    const open = Object.entries(snap).filter(([, s]) => s.status === 'open');
    if (open.length > 0) {
      fallbackNote = `Fallback active: ${open.map(([n]) => n).join(', ')} circuit open`;
    }
  } catch { /* in-memory snapshot unavailable — key health still reported */ }
  if (notch.status === 'up' && !fallbackNote) {
    return { status: 'up', latencyMs: Date.now() - t0, message: 'Notch Pay primary live' };
  }
  if (notch.status === 'up' && fallbackNote) {
    return { status: 'degraded', latencyMs: Date.now() - t0, message: fallbackNote };
  }
  if (mesomb.status === 'up') {
    return {
      status: 'degraded',
      latencyMs: Date.now() - t0,
      message: `Notch Pay down (${notch.message}); MeSomb fallback serving`,
    };
  }
  return { status: 'down', latencyMs: Date.now() - t0, message: 'No payment gateway configured' };
}

async function checkLedger(): Promise<ServiceResult> {
  const t0 = Date.now();
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (!admin) return { status: 'degraded', latencyMs: 0, message: 'Supabase not configured' };
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data, error } = await admin
      .from('ledger_reconciliation_flags')
      .select('id')
      .gte('created_at', since)
      .limit(10);
    if (error) {
      if (/does not exist|relation/i.test(error.message || '')) {
        return { status: 'degraded', latencyMs: Date.now() - t0, message: 'Ledger migration 20261008 not applied yet' };
      }
      throw error;
    }
    const n = (data ?? []).length;
    return n === 0
      ? { status: 'up', latencyMs: Date.now() - t0, message: 'Ledger reconciles (0 flags/24h)' }
      : { status: 'degraded', latencyMs: Date.now() - t0, message: `${n} reconciliation flag(s) in 24h — review` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Ledger unreachable';
    return { status: 'down', latencyMs: Date.now() - t0, message: msg };
  }
}

async function checkWithdrawals(): Promise<ServiceResult> {
  const t0 = Date.now();
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (!admin) return { status: 'degraded', latencyMs: 0, message: 'Supabase not configured' };
    const { data, error } = await admin
      .from('withdrawals')
      .select('id')
      .in('status', ['requested', 'pending_approval', 'processing'])
      .limit(100);
    if (error) {
      if (/does not exist|relation/i.test(error.message || '')) {
        return { status: 'degraded', latencyMs: Date.now() - t0, message: 'Withdrawals migration 20261008 not applied yet' };
      }
      throw error;
    }
    const n = (data ?? []).length;
    return { status: 'up', latencyMs: Date.now() - t0, message: `${n} open withdrawal(s)` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Withdrawals unreachable';
    return { status: 'down', latencyMs: Date.now() - t0, message: msg };
  }
}

async function checkHotelsListings(): Promise<ServiceResult> {
  const [hotels, listings] = await Promise.all([
    checkSupabaseTable('hotel_properties', 'hotels'),
    checkSupabaseTable('listings', 'listings'),
  ]);
  if (hotels.status === 'up' && listings.status === 'up') {
    return { status: 'up', latencyMs: Math.max(hotels.latencyMs, listings.latencyMs), message: 'Hotels + listings OK' };
  }
  return {
    status: 'degraded',
    latencyMs: Math.max(hotels.latencyMs, listings.latencyMs),
    message: [hotels.message, listings.message].filter(Boolean).join('; '),
  };
}

export async function runFullHealthCheck(): Promise<HealthReport> {
  // Monolith: rides/food/parcel health = their Supabase tables (no external APIs).
  const [
    website, firebase, auth, database, gateway, notchpay, mesomb, ridesDb, foodDb, parcelDb,
    mapsApi, wallet, ledger, withdrawals, bus, chat, push, hotelsListings,
    whatsapp, kyc, mailgun,
  ] = await Promise.all([
    pingUrl(process.env.WEBSITE_URL || '', 'website'),
    checkFirebase(),
    Promise.resolve(checkAuth()),
    checkSupabaseTable('profiles', 'database'),
    checkGateway(),
    checkNotchpay(),
    checkMeSomb(),
    checkSupabaseTable('rides', 'rides_db'),
    checkSupabaseTable('food_orders', 'food_db'),
    checkSupabaseTable('parcels', 'parcel_db'),
    pingUrl(
      `https://maps.googleapis.com/maps/api/geocode/json?address=Yaounde&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`,
      'maps_api'
    ),
    checkSupabaseTable('wallets', 'wallet'),
    checkLedger(),
    checkWithdrawals(),
    checkSupabaseTable('bus_trips', 'bus'),
    checkSupabaseTable('messages', 'chat'),
    Promise.resolve(checkPush()),
    checkHotelsListings(),
    Promise.resolve(checkWhatsApp()),
    Promise.resolve(checkKyc()),
    checkMailgun(),
  ]);

  const s3 = checkS3();

  const services: Record<string, ServiceResult> = {
    website,
    firebase,
    auth,
    database,
    gateway,
    notchpay,
    mesomb,
    rides_api: ridesDb,
    food_api: foodDb,
    parcel_api: parcelDb,
    maps_api: mapsApi,
    wallet,
    ledger,
    withdrawals,
    bus,
    chat,
    push,
    hotels_listings: hotelsListings,
    whatsapp,
    kyc,
    mailgun,
    s3,
  };

  return {
    status: aggregateOverallStatus(services),
    service: 'eatalyft-core',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    services,
  };
}

export async function checkPayments(): Promise<ServiceResult> {
  return checkGateway();
}

export async function checkDispatch(): Promise<ServiceResult> {
  return checkSupabaseTable('live_locations', 'dispatch');
}

export async function checkDatabase(): Promise<ServiceResult> {
  return checkSupabaseTable('profiles', 'supabase_db');
}

/** In-app rides health (monolith): Supabase rides table. */
export async function checkRides(): Promise<ServiceResult> {
  return checkSupabaseTable('rides', 'rides_db');
}

/** In-app food health (monolith): Supabase food_orders table. */
export async function checkFood(): Promise<ServiceResult> {
  return checkSupabaseTable('food_orders', 'food_db');
}

/** In-app parcel health (monolith): Supabase parcels table. */
export async function checkParcels(): Promise<ServiceResult> {
  return checkSupabaseTable('parcels', 'parcel_db');
}

export async function checkWallet(): Promise<ServiceResult> {
  return checkSupabaseTable('wallets', 'wallet');
}

export async function checkBus(): Promise<ServiceResult> {
  return checkSupabaseTable('bus_trips', 'bus');
}

