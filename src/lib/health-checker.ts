/**
 * EataLyft Health Checker
 * Central module for checking all platform services.
 * Designed to be called from Next.js API routes and polled by UptimeRobot.
 */

import { getDb } from '@/ai/firebase';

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

const TIMEOUT_MS = 5000;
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
    const msg = err?.name === 'AbortError' ? 'timeout after 5s' : err?.message || 'unreachable';
    console.error(`[MONITOR] ${label} DOWN — ${msg}`);
    return { status: 'down', latencyMs, message: msg };
  }
}

async function checkFirebase(): Promise<ServiceResult> {
  const t0 = Date.now();
  try {
    const db = getDb();
    if (!db) {
      console.error('[MONITOR] firebase DOWN — Admin SDK not initialized');
      return { status: 'down', latencyMs: Date.now() - t0, message: 'Admin SDK not initialized' };
    }
    await db.doc('system/settings').get();
    return { status: 'up', latencyMs: Date.now() - t0 };
  } catch (err: any) {
    const msg = err?.message || 'Firestore unreachable';
    console.error(`[MONITOR] firebase DOWN — ${msg}`);
    return { status: 'down', latencyMs: Date.now() - t0, message: msg };
  }
}

async function checkFirestoreCollection(collection: string, label: string): Promise<ServiceResult> {
  const t0 = Date.now();
  try {
    const db = getDb();
    if (!db) {
      console.error(`[MONITOR] ${label} DOWN — Admin SDK not initialized`);
      return { status: 'down', latencyMs: Date.now() - t0, message: 'Admin SDK not initialized' };
    }
    await db.collection(collection).limit(1).get();
    return { status: 'up', latencyMs: Date.now() - t0 };
  } catch (err: any) {
    const msg = err?.message || `${collection} unreachable`;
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

export async function runFullHealthCheck(): Promise<HealthReport> {
  const [website, firebase, payments, dispatch, mapsApi, rides, food, wallet, bus] =
    await Promise.all([
      pingUrl(process.env.WEBSITE_URL || 'https://eatalyft.cm', 'website'),
      checkFirebase(),
      pingUrl(process.env.PAYMENT_API_URL || 'https://mesomb.eatalyft.cm/health', 'payment_api'),
      pingUrl(process.env.DISPATCH_API_URL || 'https://dispatch.eatalyft.cm/health', 'dispatch_api'),
      pingUrl(
        `https://maps.googleapis.com/maps/api/geocode/json?address=Yaounde&key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`,
        'maps_api'
      ),
      checkFirestoreCollection('rides', 'rides'),
      checkFirestoreCollection('food_orders', 'food'),
      checkFirestoreCollection('wallets', 'wallet'),
      checkFirestoreCollection('bus', 'bus'),
    ]);

  const services: Record<string, ServiceResult> = {
    website,
    firebase,
    payment_api: payments,
    dispatch_api: dispatch,
    maps_api: mapsApi,
    rides,
    food,
    wallet,
    bus,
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
  return pingUrl(process.env.PAYMENT_API_URL || 'https://mesomb.eatalyft.cm/health', 'payment_api');
}

export async function checkDispatch(): Promise<ServiceResult> {
  return pingUrl(process.env.DISPATCH_API_URL || 'https://dispatch.eatalyft.cm/health', 'dispatch_api');
}

export async function checkDatabase(): Promise<ServiceResult> {
  return checkFirebase();
}

export async function checkRides(): Promise<ServiceResult> {
  return checkFirestoreCollection('rides', 'rides');
}

export async function checkFood(): Promise<ServiceResult> {
  return checkFirestoreCollection('food_orders', 'food');
}

export async function checkWallet(): Promise<ServiceResult> {
  return checkFirestoreCollection('wallets', 'wallet');
}

export async function checkBus(): Promise<ServiceResult> {
  return checkFirestoreCollection('bus', 'bus');
}
