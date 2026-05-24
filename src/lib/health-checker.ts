/**
 * EataLyft Health Checker
 * Central module for checking all platform services including Railway microservices.
 * Primary data layer: Supabase. Firebase checks are optional (degraded, not down, when unconfigured).
 */

import { RIDE_API_URL, PARCEL_API_URL, FOOD_API_URL } from '@/lib/api-config';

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
  const projectId    = process.env.FB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail  = process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.FB_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY;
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
  const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL;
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

function checkMeSomb(): ServiceResult {
  const configured = !!(
    process.env.MESOMB_APPLICATION_KEY &&
    process.env.MESOMB_ACCESS_KEY &&
    process.env.MESOMB_SECRET_KEY
  );
  return configured
    ? { status: 'up', latencyMs: 0, message: 'MeSomb keys configured' }
    : { status: 'down', latencyMs: 0, message: 'One or more MESOMB_* keys missing' };
}

export async function runFullHealthCheck(): Promise<HealthReport> {
  const [website, firebase, payments, ridesApi, foodApi, parcelApi, mapsApi, wallet, bus, mailgun] =
    await Promise.all([
      pingUrl(process.env.WEBSITE_URL || '', 'website'),
      checkFirebase(),
      pingUrl(process.env.PAYMENT_API_URL || '', 'payment_api'),
      pingUrl(`${RIDE_API_URL}/health`, 'rides_api'),
      pingUrl(`${FOOD_API_URL}/health`, 'food_api'),
      pingUrl(`${PARCEL_API_URL}/health`, 'parcel_api'),
      pingUrl(
        `https://maps.googleapis.com/maps/api/geocode/json?address=Yaounde&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`,
        'maps_api'
      ),
      checkSupabaseTable('wallets', 'wallet'),
      checkSupabaseTable('bus_schedules', 'bus'),
      checkMailgun(),
    ]);

  const s3     = checkS3();
  const mesomb = checkMeSomb();

  const services: Record<string, ServiceResult> = {
    website,
    firebase,
    payment_api:  payments,
    rides_api:    ridesApi,
    food_api:     foodApi,
    parcel_api:   parcelApi,
    maps_api:     mapsApi,
    wallet,
    bus,
    mailgun,
    s3,
    mesomb,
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
  return pingUrl(process.env.PAYMENT_API_URL || '', 'payment_api');
}

export async function checkDispatch(): Promise<ServiceResult> {
  return pingUrl(process.env.DISPATCH_API_URL || '', 'dispatch_api');
}

export async function checkDatabase(): Promise<ServiceResult> {
  return checkSupabaseTable('profiles', 'supabase_db');
}

/** Pings the Railway rides microservice for live health status */
export async function checkRides(): Promise<ServiceResult> {
  const [api, db] = await Promise.all([
    pingUrl(`${RIDE_API_URL}/health`, 'rides_api'),
    checkSupabaseTable('rides', 'rides_db'),
  ]);
  if (api.status === 'up') return api;
  if (db.status === 'up') return { ...db, status: 'degraded', message: 'API unreachable, Supabase OK' };
  return api;
}

/** Pings the Railway food microservice for live health status */
export async function checkFood(): Promise<ServiceResult> {
  const [api, db] = await Promise.all([
    pingUrl(`${FOOD_API_URL}/health`, 'food_api'),
    checkSupabaseTable('food_orders', 'food_db'),
  ]);
  if (api.status === 'up') return api;
  if (db.status === 'up') return { ...db, status: 'degraded', message: 'API unreachable, Supabase OK' };
  return api;
}

/** Pings the Railway parcel microservice for live health status */
export async function checkParcels(): Promise<ServiceResult> {
  const [api, db] = await Promise.all([
    pingUrl(`${PARCEL_API_URL}/health`, 'parcel_api'),
    checkSupabaseTable('parcel_bookings', 'parcel_db'),
  ]);
  if (api.status === 'up') return api;
  if (db.status === 'up') return { ...db, status: 'degraded', message: 'API unreachable, Supabase OK' };
  return api;
}

export async function checkWallet(): Promise<ServiceResult> {
  return checkSupabaseTable('wallets', 'wallet');
}

export async function checkBus(): Promise<ServiceResult> {
  return checkSupabaseTable('bus_schedules', 'bus');
}
